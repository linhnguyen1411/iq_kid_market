"""
Live Event Broker abstraction for Classroom Live Sessions.
Supports:
- InMemoryLiveBroker (Default for single-process test runs and local dev)
- RedisLiveBroker (Optional for multi-worker horizontal scaling via Redis Pub/Sub)
"""

import asyncio
import json
import logging
import os
from abc import ABC, abstractmethod
from typing import Any, Callable, Coroutine, Dict, Set

logger = logging.getLogger("iqkids.live_broker")


class LiveEventBroker(ABC):
    """Abstract interface for publishing and subscribing to live session events."""

    @abstractmethod
    async def publish(self, session_id: str, event: dict[str, Any]) -> None:
        """Publish an event to all subscribers of a session."""
        pass

    @abstractmethod
    async def subscribe(
        self, session_id: str, callback: Callable[[dict[str, Any]], Coroutine[Any, Any, None]]
    ) -> None:
        """Subscribe a listener callback to events for a specific session."""
        pass

    @abstractmethod
    async def unsubscribe(
        self, session_id: str, callback: Callable[[dict[str, Any]], Coroutine[Any, Any, None]]
    ) -> None:
        """Unsubscribe a listener callback from a session."""
        pass


class InMemoryLiveBroker(LiveEventBroker):
    """
    In-memory pub/sub broker for single-instance / test execution.
    Maintains sets of async callbacks per session_id.
    """

    def __init__(self):
        self._subscribers: Dict[str, Set[Callable[[dict[str, Any]], Coroutine[Any, Any, None]]]] = {}
        self._lock = asyncio.Lock()

    async def publish(self, session_id: str, event: dict[str, Any]) -> None:
        async with self._lock:
            callbacks = list(self._subscribers.get(session_id, set()))

        for cb in callbacks:
            try:
                # Dispatch concurrently or await safely
                asyncio.create_task(cb(event))
            except Exception as e:
                logger.error(f"[InMemoryLiveBroker] Error dispatching event to subscriber: {e}")

    async def subscribe(
        self, session_id: str, callback: Callable[[dict[str, Any]], Coroutine[Any, Any, None]]
    ) -> None:
        async with self._lock:
            if session_id not in self._subscribers:
                self._subscribers[session_id] = set()
            self._subscribers[session_id].add(callback)

    async def unsubscribe(
        self, session_id: str, callback: Callable[[dict[str, Any]], Coroutine[Any, Any, None]]
    ) -> None:
        async with self._lock:
            if session_id in self._subscribers:
                self._subscribers[session_id].discard(callback)
                if not self._subscribers[session_id]:
                    del self._subscribers[session_id]


class RedisLiveBroker(LiveEventBroker):
    """
    Production-ready Redis Pub/Sub broker for multi-worker deployments.
    Falls back gracefully if Redis is unavailable or disconnected.
    """

    def __init__(self, redis_url: str):
        self.redis_url = redis_url
        self._redis_client = None
        self._local_broker = InMemoryLiveBroker()

    async def _get_client(self):
        if self._redis_client is None:
            try:
                import redis.asyncio as aioredis  # type: ignore
                self._redis_client = aioredis.from_url(self.redis_url, decode_responses=True)
            except Exception as e:
                logger.warning(f"[RedisLiveBroker] Could not connect to Redis at {self.redis_url}: {e}. Falling back to in-memory.")
                return None
        return self._redis_client

    async def publish(self, session_id: str, event: dict[str, Any]) -> None:
        client = await self._get_client()
        if client:
            try:
                channel = f"live:session:{session_id}"
                payload = json.dumps(event)
                await client.publish(channel, payload)
                # Also deliver locally in case local clients are attached
                await self._local_broker.publish(session_id, event)
                return
            except Exception as e:
                logger.error(f"[RedisLiveBroker] Failed to publish to Redis: {e}. Falling back to local broker.")
        
        await self._local_broker.publish(session_id, event)

    async def subscribe(
        self, session_id: str, callback: Callable[[dict[str, Any]], Coroutine[Any, Any, None]]
    ) -> None:
        await self._local_broker.subscribe(session_id, callback)

    async def unsubscribe(
        self, session_id: str, callback: Callable[[dict[str, Any]], Coroutine[Any, Any, None]]
    ) -> None:
        await self._local_broker.unsubscribe(session_id, callback)


# Singleton broker factory
_GLOBAL_BROKER: LiveEventBroker | None = None


def get_live_broker() -> LiveEventBroker:
    global _GLOBAL_BROKER
    if _GLOBAL_BROKER is None:
        redis_url = os.getenv("REDIS_URL")
        if redis_url:
            _GLOBAL_BROKER = RedisLiveBroker(redis_url)
        else:
            _GLOBAL_BROKER = InMemoryLiveBroker()
    return _GLOBAL_BROKER
