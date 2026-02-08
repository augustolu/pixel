export interface Coordinate {
    x: number;
    y: number;
}

export interface Pixel {
    x: number;
    y: number;
    color: string;
    ownerId?: string;
    blueprintId?: string;
    layerCount?: number; // For "Hardening Law"
}

export interface Chunk {
    id: string; // "x_y"
    pixels: Pixel[];
}

export interface PixelUpdatePacket {
    chunkId: string;
    pixels: Pixel[];
}

export interface Parcel {
    id: string;
    ownerId: string;
    x: number;
    y: number;
    width: number;
    height: number;
    createdAt: number;
    lastUpkeep: number;
}

export interface Blueprint {
    id: string;
    ownerId: string;
    data: Pixel[];
    createdAt: number;
    integrity: number;
    status: 'active' | 'destroyed' | 'damaged';
    totalPixels: number;
    damagedPixels: number;
    description?: string;
    link?: string;
    is_link_active?: boolean;
}
