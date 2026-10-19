/**
 * Live WebSocket client service with ticket-based authentication,
 * automatic reconnect with exponential backoff, heartbeat (ping/pong),
 * and event sequence gap detection for authoritative state resync.
 */

import { api } from './api';
import { LiveEventEnvelope } from '../types';

export type LiveEventHandler = (envelope: LiveEventEnvelope) => void;
export type LiveStatusHandler = (connected: boolean) => void;
export type LiveResyncHandler = () => void;

export class LiveSocketClient {
  private sessionId: string;
  private ws: WebSocket | null = null;
  private pingInterval: any = null;
  private reconnectTimeout: any = null;
  private isDestroyed: boolean = false;
  private lastSeenSeq: number = 0;
  private reconnectAttempts: number = 0;
  private maxReconnectAttempts: number = 5;

  private listeners: Set<LiveEventHandler> = new Set();
  private statusListeners: Set<LiveStatusHandler> = new Set();
  private resyncListeners: Set<LiveResyncHandler> = new Set();

  constructor(sessionId: string) {
    this.sessionId = sessionId;
  }

  public subscribe(handler: LiveEventHandler): () => void {
    this.listeners.add(handler);
    return () => this.listeners.delete(handler);
  }

  public onStatusChange(handler: LiveStatusHandler): () => void {
    this.statusListeners.add(handler);
    return () => this.statusListeners.delete(handler);
  }

  public onResyncNeeded(handler: LiveResyncHandler): () => void {
    this.resyncListeners.add(handler);
    return () => this.resyncListeners.delete(handler);
  }

  public async connect(): Promise<void> {
    if (this.isDestroyed) return;

    try {
      // 1. Fetch short-lived single-use ticket
      const ticketRes = await api.live.getTicket(this.sessionId);
      if (!ticketRes || !ticketRes.ticket) {
        throw new Error('Failed to obtain live session ticket');
      }

      // 2. Build WebSocket URL
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const host = window.location.host;
      const wsUrl = `${protocol}//${host}/api/live/ws/${encodeURIComponent(this.sessionId)}?ticket=${encodeURIComponent(ticketRes.ticket)}`;

      this.ws = new WebSocket(wsUrl);

      this.ws.onopen = () => {
        this.reconnectAttempts = 0;
        this.notifyStatus(true);
        this.startHeartbeat();
      };

      this.ws.onmessage = (event) => {
        try {
          const envelope: LiveEventEnvelope = JSON.parse(event.data);
          if (envelope.type === 'pong') {
            return;
          }

          // Sequence gap detection
          if (envelope.seq) {
            if (this.lastSeenSeq > 0 && envelope.seq > this.lastSeenSeq + 1) {
              // Gap detected -> notify resync
              this.notifyResync();
            }
            this.lastSeenSeq = Math.max(this.lastSeenSeq, envelope.seq);
          }

          // Dispatch event to all listeners
          for (const listener of this.listeners) {
            listener(envelope);
          }
        } catch (err) {
          console.warn('[LiveSocketClient] Error handling message:', err);
        }
      };

      this.ws.onclose = (event) => {
        this.cleanupSocket();
        this.notifyStatus(false);
        if (!this.isDestroyed && event.code !== 4001 && event.code !== 4003 && event.code !== 4004) {
          this.scheduleReconnect();
        }
      };

      this.ws.onerror = (err) => {
        console.warn('[LiveSocketClient] WebSocket error:', err);
      };
    } catch (err) {
      console.warn('[LiveSocketClient] Connection attempt failed:', err);
      this.notifyStatus(false);
      this.scheduleReconnect();
    }
  }

  private startHeartbeat(): void {
    this.stopHeartbeat();
    this.pingInterval = setInterval(() => {
      if (this.ws && this.ws.readyState === WebSocket.OPEN) {
        try {
          this.ws.send(JSON.stringify({ type: 'ping' }));
        } catch {
          // ignore
        }
      }
    }, 20000);
  }

  private stopHeartbeat(): void {
    if (this.pingInterval) {
      clearInterval(this.pingInterval);
      this.pingInterval = null;
    }
  }

  private scheduleReconnect(): void {
    if (this.isDestroyed || this.reconnectAttempts >= this.maxReconnectAttempts) return;

    this.reconnectAttempts += 1;
    const delay = Math.min(1000 * Math.pow(1.5, this.reconnectAttempts), 10000);

    if (this.reconnectTimeout) clearTimeout(this.reconnectTimeout);
    this.reconnectTimeout = setTimeout(() => {
      this.connect();
    }, delay);
  }

  private cleanupSocket(): void {
    this.stopHeartbeat();
    if (this.ws) {
      this.ws.onopen = null;
      this.ws.onmessage = null;
      this.ws.onclose = null;
      this.ws.onerror = null;
      try {
        this.ws.close();
      } catch {
        // ignore
      }
      this.ws = null;
    }
  }

  private notifyStatus(connected: boolean): void {
    for (const handler of this.statusListeners) {
      handler(connected);
    }
  }

  private notifyResync(): void {
    for (const handler of this.resyncListeners) {
      handler();
    }
  }

  public disconnect(): void {
    this.isDestroyed = true;
    if (this.reconnectTimeout) {
      clearTimeout(this.reconnectTimeout);
      this.reconnectTimeout = null;
    }
    this.cleanupSocket();
    this.listeners.clear();
    this.statusListeners.clear();
    this.resyncListeners.clear();
  }
}
