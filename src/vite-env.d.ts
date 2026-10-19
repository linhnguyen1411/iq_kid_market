/// <reference types="vite/client" />
/// <reference types="vite-plugin-pwa/client" />

declare module '@ngochoinct/ui-builder';

declare module '@ngochoinct/ui-builder/react' {
  import React from 'react';

  export type MascotPose = string;
  export type BackgroundName = string;
  export type PixelIconName = string;

  export interface MascotProps extends React.HTMLAttributes<HTMLDivElement> {
    pose?: MascotPose;
    size?: number;
    className?: string;
    style?: React.CSSProperties;
  }
  export const Mascot: React.FC<MascotProps>;

  export interface PixelIconProps extends React.ImgHTMLAttributes<HTMLImageElement> {
    name: string;
    category?: string;
    size?: number;
    className?: string;
    style?: React.CSSProperties;
  }
  export const PixelIcon: React.FC<PixelIconProps>;

  export interface PixelBackgroundProps extends React.HTMLAttributes<HTMLDivElement> {
    name: BackgroundName;
    fit?: 'cover' | 'contain' | 'fill';
    overlay?: string;
    style?: React.CSSProperties;
    children?: React.ReactNode;
  }
  export const PixelBackground: React.FC<PixelBackgroundProps>;

  export interface PixelTileProps extends React.ImgHTMLAttributes<HTMLImageElement> {
    name: string;
    size?: number;
    className?: string;
    style?: React.CSSProperties;
  }
  export const PixelTile: React.FC<PixelTileProps>;

  export function getBlobAutotileIndex(neighbors: any): number;
}
