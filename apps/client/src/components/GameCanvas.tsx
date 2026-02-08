"use client";

import { useEffect, useRef, useState, MouseEvent, WheelEvent } from 'react';
import { useGameSocket } from '../hooks/useGameSocket';
import AdminDashboard from './AdminDashboard';
import Sidebar from './Sidebar';
import { calculatePixelCost, calculateGriefingPenalty } from '@pixel/shared';
import { AuthForms } from './AuthForms';
const CELL_SIZE = 10;
const PROPER_COLORS = [
    '#000000', // Black
    '#515252', // Dark Grey
    '#898D90', // Grey
    '#D4D7D9', // Light Grey
    '#FFFFFF', // White
    '#BE0039', // Dark Red
    '#FF4500', // Red
    '#FFA800', // Orange
    '#FFD635', // Yellow
    '#00A368', // Dark Green
    '#7EED56', // Light Green
    '#2450A4', // Dark Blue
    '#3690EA', // Blue
    '#51E9F4', // Cyan
    '#811E9F', // Dark Purple
    '#B44AC0', // Purple
    '#FF99AA', // Pink
    '#9C6926', // Brown
    '#6D482F', // Dark Brown
];

const BOARD_WIDTH = 1024;
const BOARD_HEIGHT = 1024;

export default function GameCanvas() {
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const {
        isConnected,
        user,
        login,
        logout,
        pixels,
        balance,
        placePixel,
        placePixelsBatch,
        placeBomb,
        repairBlueprint,
        fetchMyBlueprints,
        fetchBlueprint,
        blueprintsCache,
        myBlueprints,
        updateViewport,
        adminAddCoins,
        adminPurgeAll,
        userCount,
        socketId,
        socket
    } = useGameSocket();

    // Sketch State
    const [sketchPixels, setSketchPixels] = useState<Map<string, string>>(new Map());
    const [sketchCost, setSketchCost] = useState(0);
    const [griefPenalty, setGriefPenalty] = useState(0);
    const [showMyDrawings, setShowMyDrawings] = useState(false);


    // --- Unified Coordinate State (OWOP Style) ---
    // Offset = The Screen Coordinate (0,0) corresponds to which World Coordinate?
    // Actually simpler: Offset is the Translation vector applied to the context.
    // Screen = (World * Scale) + Offset
    const [offset, setOffset] = useState({ x: 50, y: 50 }); // Start slightly offset to see edges
    const [scale, setScale] = useState(1);
    const [windowSize, setWindowSize] = useState({ width: 0, height: 0 });

    const [activeTool, setActiveTool] = useState<'brush' | 'fill' | 'bomb'>('brush');
    const [brushSize, setBrushSize] = useState(1);
    const [fillSpeed, setFillSpeed] = useState(50);
    const [isSliderOpen, setIsSliderOpen] = useState(false);
    const [metadata, setMetadata] = useState({ description: '', link: '' });



    // Interaction State
    const [isPanning, setIsPanning] = useState(false);
    const [isPainting, setIsPainting] = useState(false);
    const [dragStart, setDragStart] = useState({ x: 0, y: 0 }); // Screen coords
    const [offsetStart, setOffsetStart] = useState({ x: 0, y: 0 });

    // Cursor State
    const mousePos = useRef<{ x: number, y: number } | null>(null); // Screen coords
    const isSpacePressed = useRef(false);
    const lastPaintedRef = useRef<{ x: number, y: number } | null>(null); // Grid coords
    const [hoveredCell, setHoveredCell] = useState<{ x: number, y: number } | null>(null);
    const hoveredCellRef = useRef<{ x: number, y: number } | null>(null);
    useEffect(() => { hoveredCellRef.current = hoveredCell; }, [hoveredCell]);

    // Fetch Blueprint Details on Hover
    useEffect(() => {
        if (hoveredCell) {
            const pixel = pixels.get(`${hoveredCell.x}_${hoveredCell.y}`);
            if (pixel && pixel.blueprintId && !blueprintsCache.has(pixel.blueprintId)) {
                fetchBlueprint(pixel.blueprintId);
            }
        }
    }, [hoveredCell, pixels, blueprintsCache, fetchBlueprint]);

    // Fetch My Blueprints when panel opens
    useEffect(() => {
        if (showMyDrawings) {
            fetchMyBlueprints();
        }
    }, [showMyDrawings, fetchMyBlueprints]);

    // Explosion Handler
    useEffect(() => {
        if (!socket) return;

        const handleExplosion = (data: { x: number, y: number }) => {
            const id = Date.now() + Math.random();
            setExplosions(prev => [...prev, { id, x: data.x, y: data.y }]);

            // Remove after animation (0.8s)
            setTimeout(() => {
                setExplosions(prev => prev.filter(e => e.id !== id));
            }, 800);
        };

        socket.on('explosion', handleExplosion);
        return () => { socket.off('explosion', handleExplosion); };
    }, [socket]);

    const [cursorImage, setCursorImage] = useState<HTMLImageElement | null>(null);

    // Initial Color - Default Black
    const [selectedColor, setSelectedColor] = useState('#000000');

    // Feedback State
    const [toastMessage, setToastMessage] = useState<{ text: string, type: 'error' | 'info' } | null>(null);
    const toastTimeoutRef = useRef<NodeJS.Timeout | null>(null);
    // Brush Heat System (Soft Limit: 1000 px/sec)
    const drawHeat = useRef(0);
    const lastHeatUpdate = useRef(Date.now());
    const isFillingRef = useRef(false);

    // Effects State
    const [effects, setEffects] = useState<{ x: number, y: number, color: string, time: number }[]>([]);
    const [explosions, setExplosions] = useState<{ id: number, x: number, y: number }[]>([]);

    // Initial Window Size & Resize Handler
    useEffect(() => {
        const handleResize = () => {
            setWindowSize({ width: window.innerWidth, height: window.innerHeight });
        };

        const handleKeyDown = (e: KeyboardEvent) => {
            if (e.code === 'Space') {
                isSpacePressed.current = true;
                // Don't prevent default here to allow UI interaction if needed, 
                // but we will use it for canvas panning.
            }
            // Block Ctrl+Alt zoom and other browser shortcuts
            if (e.ctrlKey && (e.altKey || e.shiftKey || e.key === '+' || e.key === '-' || e.key === '0')) {
                e.preventDefault();
            }
        };

        const handleKeyUp = (e: KeyboardEvent) => {
            if (e.code === 'Space') {
                isSpacePressed.current = false;
            }
        };

        const handleWheelGlobal = (e: any) => {
            // Only prevent default for wheel events on the window to stop browser-level zooming
            // but let specifically tagged or un-halted events through if needed.
            // Actually, we'll handle everything inside the component's handleWheel.
            if (e.ctrlKey) {
                e.preventDefault();
            }
        };

        handleResize(); // Set initial
        window.addEventListener('resize', handleResize);
        window.addEventListener('keydown', handleKeyDown, { capture: true });
        window.addEventListener('keyup', handleKeyUp, { capture: true });
        window.addEventListener('wheel', handleWheelGlobal, { passive: false });

        return () => {
            window.removeEventListener('resize', handleResize);
            window.removeEventListener('keydown', handleKeyDown, { capture: true } as any);
            window.removeEventListener('keyup', handleKeyUp, { capture: true } as any);
            window.removeEventListener('wheel', handleWheelGlobal);
        };
    }, []);

    // Load Cursor Image
    useEffect(() => {
        const img = new Image();
        img.src = '/cursor.png';
        img.onload = () => setCursorImage(img);
        img.onerror = () => console.log("No custom cursor found, using fallback.");
    }, []);

    // --- Helpers ---

    // Transform Screen Coordinates -> World Coordinates
    const screenToWorld = (screenX: number, screenY: number) => {
        return {
            x: (screenX - offset.x) / scale,
            y: (screenY - offset.y) / scale
        };
    };

    // Transform World Coordinates -> Screen Coordinates
    const worldToScreen = (worldX: number, worldY: number) => {
        return {
            x: (worldX * scale) + offset.x,
            y: (worldY * scale) + offset.y
        };
    };

    const getCellFromWorld = (worldX: number, worldY: number) => {
        return {
            x: Math.floor(worldX / CELL_SIZE),
            y: Math.floor(worldY / CELL_SIZE)
        };
    };

    const addEffect = (x: number, y: number, color: string, delay: number = 0) => {
        if (delay > 0) {
            setTimeout(() => {
                setEffects(prev => [...prev, { x, y, color, time: Date.now() }]);
            }, delay);
        } else {
            setEffects(prev => [...prev, { x, y, color, time: Date.now() }]);
        }
    };


    // Bresenham's Line Algorithm for gap filling
    const getLinePoints = (x0: number, y0: number, x1: number, y1: number) => {
        const points = [];
        const dx = Math.abs(x1 - x0);
        const dy = Math.abs(y1 - y0);
        const sx = (x0 < x1) ? 1 : -1;
        const sy = (y0 < y1) ? 1 : -1;
        let err = dx - dy;

        while (true) {
            points.push({ x: x0, y: y0 });
            if (x0 === x1 && y0 === y1) break;
            const e2 = 2 * err;
            if (e2 > -dy) { err -= dy; x0 += sx; }
            if (e2 < dx) { err += dx; y0 += sy; }
        }
        return points;
    };

    const showToast = (text: string, type: 'error' | 'info' = 'error') => {
        setToastMessage({ text, type });
        if (toastTimeoutRef.current) clearTimeout(toastTimeoutRef.current);
        toastTimeoutRef.current = setTimeout(() => setToastMessage(null), 4000);
    };

    const progressiveFill = (startX: number, startY: number, targetColor: string) => {
        if (isFillingRef.current) return;

        const startPixelKey = `${startX}_${startY}`;
        const startColor = pixels.get(startPixelKey) || '#FFFFFF';
        if (startColor === targetColor) return;

        isFillingRef.current = true;
        const queue: { x: number, y: number }[] = [{ x: startX, y: startY }];
        const visited = new Set<string>();
        visited.add(startPixelKey);

        let currentSketchPixels = new Map(sketchPixels);
        let currentCost = sketchCost;

        const processBatch = () => {
            if (queue.length === 0 || !isFillingRef.current) {
                isFillingRef.current = false;
                return;
            }

            // Fill Speed corresponds to pixels per frame (1-100)
            const batchSize = Math.max(1, Math.floor(fillSpeed));
            let processedThisFrame = 0;

            while (processedThisFrame < batchSize && queue.length > 0) {
                const { x, y } = queue.shift()!;
                processedThisFrame++;

                // Try to fill neighbors
                const neighbors = [
                    { x: x + 1, y }, { x: x - 1, y },
                    { x, y: y + 1 }, { x, y: y - 1 }
                ];

                for (const n of neighbors) {
                    const key = `${n.x}_${n.y}`;
                    if (n.x >= 0 && n.x < BOARD_WIDTH && n.y >= 0 && n.y < BOARD_HEIGHT && !visited.has(key)) {
                        const nColor = pixels.get(key) || '#FFFFFF';
                        if (nColor === startColor) {
                            // Check cost
                            const pCost = calculatePixelCost(pixels.get(key));
                            if (currentCost + pCost <= balance) {
                                visited.add(key);
                                queue.push(n);
                                currentSketchPixels.set(key, targetColor);
                                currentCost += pCost;
                                addEffect(n.x, n.y, targetColor, 100);
                            }
                        }
                    }
                }
            }

            // Update State
            setSketchPixels(new Map(currentSketchPixels));
            setSketchCost(currentCost);

            // Sync Penalty
            const pArray = Array.from(currentSketchPixels.entries()).map(([k]) => {
                const [x, y] = k.split('_').map(Number);
                return { x, y };
            });
            setGriefPenalty(calculateGriefingPenalty(pArray));

            if (queue.length > 0) {
                requestAnimationFrame(processBatch);
            } else {
                isFillingRef.current = false;
            }
        };

        requestAnimationFrame(processBatch);
    };

    // Input Type State for Cursor Visibility
    const [inputType, setInputType] = useState<'mouse' | 'touch' | 'pen'>('mouse');

    // Multi-touch State
    const activePointers = useRef<Map<number, { x: number, y: number }>>(new Map());
    const prevPinchDist = useRef<number>(-1);
    const prevPinchCenter = useRef<{ x: number, y: number } | null>(null);
    const paintingPointerId = useRef<number | null>(null);
    const isPaintingRef = useRef(false);


    const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
        e.preventDefault();
        canvasRef.current?.setPointerCapture(e.pointerId);
        // Multi-device cleanup: If the pointer type changed, clear old pointers from other devices
        if (e.pointerType !== inputType) {
            activePointers.current.clear();
            setInputType(e.pointerType as any);
        }

        // Track Pointer
        activePointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

        // Multi-touch Detection
        if (activePointers.current.size === 2) {
            // Cancel Painting/Panning if 2nd finger drops
            setIsPainting(false);
            isPaintingRef.current = false;
            setIsPanning(false);
            paintingPointerId.current = null;
            prevPinchDist.current = -1;
            prevPinchCenter.current = null;
            return;
        }

        // Standard Interaction (1 Finger / Mouse)
        // Panning: Right Click (2), Middle Click (1), or Space + Left Click (0)
        if (e.button === 2 || e.button === 1 || (e.button === 0 && isSpacePressed.current) || (e.pointerType === 'touch' && activePointers.current.size === 1)) {
            // If it's a touch and we have only 1 pointer, we might be starting a pan if not painting
            // But we'll prioritize Right/Middle/Space for clear "Panning" intent.
            const shouldPan = e.button === 2 || e.button === 1 || isSpacePressed.current;

            if (shouldPan) {
                setIsPanning(true);
                setDragStart({ x: e.clientX, y: e.clientY });
                setOffsetStart({ x: offset.x, y: offset.y });
                return; // Don't do other actions if panning
            }
        }

        if (e.button === 0 && activePointers.current.size === 1 && !isSpacePressed.current) { // Left Click / 1 Finger Touch -> Action
            setIsSliderOpen(false);
            const worldPos = screenToWorld(e.clientX, e.clientY);
            const cell = getCellFromWorld(worldPos.x, worldPos.y);

            if (activeTool === 'fill') {
                if (cell.x >= 0 && cell.x < BOARD_WIDTH && cell.y >= 0 && cell.y < BOARD_HEIGHT) {
                    progressiveFill(cell.x, cell.y, selectedColor);
                }
                return;
            }

            if (activeTool === 'bomb') {
                if (cell.x >= 0 && cell.x < BOARD_WIDTH && cell.y >= 0 && cell.y < BOARD_HEIGHT) {
                    placeBomb(cell.x, cell.y);
                }
                return;
            }

            // TOUCH GHOST-DOT FIX:
            // If it's a touch, don't immediately set isPaintingRef.current = true.
            // We wait for movement in handlePointerMove to decide if it's a drawing or a pan.
            // Mouse/Pen can paint immediately for precision.
            paintingPointerId.current = e.pointerId;
            if (e.pointerType === 'touch') {
                setIsPainting(true); // Still set UI state for cursor etc.
                isPaintingRef.current = false; // Internal ref stays false until threshold
            } else {
                setIsPainting(true);
                isPaintingRef.current = true;
            }

            if (cell.x >= 0 && cell.x < BOARD_WIDTH && cell.y >= 0 && cell.y < BOARD_HEIGHT) {
                const brushPoints: { x: number, y: number }[] = [];
                const radius = (brushSize - 1) / 2;

                for (let dx = -Math.floor(radius); dx <= Math.ceil(radius); dx++) {
                    for (let dy = -Math.floor(radius); dy <= Math.ceil(radius); dy++) {
                        if (dx * dx + dy * dy <= radius * radius) {
                            const px = cell.x + dx;
                            const py = cell.y + dy;
                            if (px >= 0 && px < BOARD_WIDTH && py >= 0 && py < BOARD_HEIGHT) {
                                brushPoints.push({ x: px, y: py });
                            }
                        }
                    }
                }

                if (brushPoints.length === 0) return;

                let incrementalCost = 0;
                const nextPixels = new Map(sketchPixels);
                let hasChanges = false;

                brushPoints.forEach(p => {
                    const key = `${p.x}_${p.y}`;
                    if (!nextPixels.has(key)) {
                        const pCost = calculatePixelCost(pixels.get(key));
                        if (sketchCost + incrementalCost + pCost + griefPenalty <= balance) {
                            nextPixels.set(key, selectedColor);
                            incrementalCost += pCost;
                            addEffect(p.x, p.y, selectedColor, 300);
                            hasChanges = true;
                        }
                    }
                });

                if (hasChanges) {
                    setSketchPixels(nextPixels);
                    setSketchCost(prev => prev + incrementalCost);

                    const pArray = Array.from(nextPixels.entries()).map(([k]) => {
                        const [x, y] = k.split('_').map(Number);
                        return { x, y };
                    });
                    setGriefPenalty(calculateGriefingPenalty(pArray));

                    lastPaintedRef.current = cell;
                }
            }
        }
    };

    // --- Rendering Loop ---
    useEffect(() => {
        const canvas = canvasRef.current;
        if (!canvas) return;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        // Disable anti-aliasing for pixel perfection
        ctx.imageSmoothingEnabled = false;

        let animationFrameId: number;

        const render = () => {
            // VOID Background - Grey
            ctx.fillStyle = '#C0C0C0'; // The void
            ctx.fillRect(0, 0, canvas.width, canvas.height);

            ctx.save();

            // --- TRANSFORM TO WORLD SPACE ---
            // Order: Translate then Scale
            ctx.translate(offset.x, offset.y);
            ctx.scale(scale, scale);

            // DRAW PLAYABLE SHEET (White)
            ctx.fillStyle = '#FFFFFF';
            ctx.fillRect(0, 0, BOARD_WIDTH * CELL_SIZE, BOARD_HEIGHT * CELL_SIZE);


            // --- HIERARCHICAL GRID RENDERING (PROFESSIONAL DYNAMIC LOD) ---
            const visibleWorldStart = screenToWorld(0, 0);
            const visibleWorldEnd = screenToWorld(canvas.width, canvas.height);

            // 1. MINOR GRID (Pixel Grid)
            // Starts fading in at scale 0.8, fully visible at scale 2.0
            const picoAlpha = Math.max(0, Math.min(0.6, (scale - 0.8) * 1.5));
            if (picoAlpha > 0) {
                const minorStep = CELL_SIZE;
                const mStartX = Math.max(0, Math.floor(visibleWorldStart.x / minorStep) * minorStep);
                const mEndX = Math.min(BOARD_WIDTH * CELL_SIZE, Math.ceil(visibleWorldEnd.x / minorStep) * minorStep);
                const mStartY = Math.max(0, Math.floor(visibleWorldStart.y / minorStep) * minorStep);
                const mEndY = Math.min(BOARD_HEIGHT * CELL_SIZE, Math.ceil(visibleWorldEnd.y / minorStep) * minorStep);

                ctx.save();
                ctx.globalAlpha = picoAlpha;
                ctx.strokeStyle = '#94A3B8'; // Slate 400
                // Make lines consistent (solid) and crisp (1px screen width)
                ctx.lineWidth = 1 / scale;

                // No dash -> Solid grid
                ctx.beginPath();
                for (let x = mStartX; x <= mEndX; x += minorStep) {
                    ctx.moveTo(x, mStartY);
                    ctx.lineTo(x, mEndY);
                }
                for (let y = mStartY; y <= mEndY; y += minorStep) {
                    ctx.moveTo(mStartX, y);
                    ctx.lineTo(mEndX, y);
                }
                ctx.stroke();
                ctx.restore();
            }

            // 2. MAJOR GRID (Solid - 16x16 Blocks)
            let majorGridStep = CELL_SIZE * 16;
            const majorAlpha = 0.12; // Very subtle for professional look

            if (scale < 0.1) {
                majorGridStep = CELL_SIZE * 16 * 4; // Expand structure at distance
            }

            const startX = Math.max(0, Math.floor(visibleWorldStart.x / majorGridStep) * majorGridStep);
            const endX = Math.min(BOARD_WIDTH * CELL_SIZE, Math.ceil(visibleWorldEnd.x / majorGridStep) * majorGridStep);
            const startY = Math.max(0, Math.floor(visibleWorldStart.y / majorGridStep) * majorGridStep);
            const endY = Math.min(BOARD_HEIGHT * CELL_SIZE, Math.ceil(visibleWorldEnd.y / majorGridStep) * majorGridStep);

            ctx.save();
            ctx.globalAlpha = majorAlpha;
            ctx.strokeStyle = '#334155'; // Slate 700 (Structure)
            // Ensure line is at least 1.5px on screen to avoid anti-aliasing artifacts (dirty dots)
            ctx.lineWidth = Math.max(1, 1.5 / scale);
            ctx.beginPath();

            for (let x = startX; x <= endX; x += majorGridStep) {
                ctx.moveTo(startX, startY); // Dummy move to handle empty beginPath if needed
                ctx.moveTo(x, startY);
                ctx.lineTo(x, endY);
            }
            for (let y = startY; y <= endY; y += majorGridStep) {
                ctx.moveTo(startX, y);
                ctx.lineTo(endX, y);
            }
            ctx.stroke();
            ctx.restore();

            pixels.forEach((pixel) => {
                let alpha = 1.0;
                if (showMyDrawings) {
                    const isMine = user && (pixel.ownerId === user.id);
                    if (!isMine) alpha = 0.2;
                }
                ctx.globalAlpha = alpha;
                ctx.fillStyle = pixel.color;
                ctx.fillRect(pixel.x * CELL_SIZE, pixel.y * CELL_SIZE, CELL_SIZE, CELL_SIZE);
            });
            ctx.globalAlpha = 1.0;

            // --- SKETCH DRAWING (Local Only) ---
            sketchPixels.forEach((color, key) => {
                const [x, y] = key.split('_').map(Number);
                ctx.globalAlpha = 0.7; // Slightly translucent to show it's a sketch
                ctx.fillStyle = color;
                ctx.fillRect(x * CELL_SIZE, y * CELL_SIZE, CELL_SIZE, CELL_SIZE);
                ctx.globalAlpha = 1.0;
            });

            // --- EFFECTS RENDERING (Validation Trail) ---
            const now = Date.now();
            const ACTIVE_DURATION = 500; // ms

            // OPTIMIZATION: LOD Guard - Skip small effects at distance
            if (scale > 0.3) {
                ctx.lineWidth = 2 / scale;

                effects.forEach(effect => {
                    const age = now - effect.time;
                    if (age < ACTIVE_DURATION) {
                        // OPTIMIZATION: Frustum Culling - Only draw if visible (plus margin)
                        const margin = 2; // cells
                        if (
                            effect.x >= visibleWorldStart.x / CELL_SIZE - margin &&
                            effect.x <= visibleWorldEnd.x / CELL_SIZE + margin &&
                            effect.y >= visibleWorldStart.y / CELL_SIZE - margin &&
                            effect.y <= visibleWorldEnd.y / CELL_SIZE + margin
                        ) {
                            const progress = age / ACTIVE_DURATION;
                            const alpha = 1 - progress;
                            const sizeOp = progress * 0.5; // Expand slightly

                            ctx.globalAlpha = alpha;
                            ctx.strokeStyle = effect.color;

                            const drawX = (effect.x - sizeOp / 2) * CELL_SIZE;
                            const drawY = (effect.y - sizeOp / 2) * CELL_SIZE;
                            const drawSize = CELL_SIZE * (1 + sizeOp);

                            ctx.strokeRect(drawX, drawY, drawSize, drawSize);
                        }
                    }
                });
            }
            ctx.globalAlpha = 1.0; // Reset

            // --- GHOST PIXEL (HOVER) ---
            if (hoveredCell && !isPanning && !isPainting) {
                // Ensure hover is within bounds
                if (hoveredCell.x >= 0 && hoveredCell.x < BOARD_WIDTH &&
                    hoveredCell.y >= 0 && hoveredCell.y < BOARD_HEIGHT) {

                    // Hollow Border
                    ctx.strokeStyle = selectedColor;
                    ctx.lineWidth = 2 / scale;
                    ctx.strokeRect(hoveredCell.x * CELL_SIZE, hoveredCell.y * CELL_SIZE, CELL_SIZE, CELL_SIZE);
                }
            }

            ctx.restore();
            // --- END WORLD SPACE ---

            // --- SCREEN SPACE UI ---

            // Custom Cursor (Only for Mouse)
            if (mousePos.current && inputType === 'mouse') {
                const { x, y } = mousePos.current;

                ctx.save();
                ctx.translate(x, y);

                if (cursorImage) {
                    // Enable smoothing for the high-res cursor image specifically
                    ctx.imageSmoothingEnabled = true;
                    ctx.imageSmoothingQuality = 'high';

                    // Draw at a reasonable size (e.g. 32x32) or original if small
                    const cursorSize = 28;
                    ctx.drawImage(cursorImage, 0, 0, cursorSize, cursorSize);

                    // Reset smoothing for the next frame's pixel rendering
                    ctx.imageSmoothingEnabled = false;
                } else {
                    // Fallback Cursor
                    ctx.beginPath();
                    ctx.moveTo(0, 0);
                    ctx.lineTo(0, 21);
                    ctx.lineTo(6, 16);
                    ctx.lineTo(14, 16);
                    ctx.closePath();
                    ctx.fillStyle = '#2D2D2D';
                    ctx.fill();
                    ctx.strokeStyle = '#FFFFFF';
                    ctx.lineWidth = 1;
                    ctx.stroke();
                }

                ctx.restore();
            }

            animationFrameId = requestAnimationFrame(render);
        };

        render();

        return () => cancelAnimationFrame(animationFrameId);
    }, [pixels, sketchPixels, offset, scale, hoveredCell, selectedColor, isPanning, isPainting, cursorImage, effects, showMyDrawings, socketId, inputType]);

    // Cleanup Effects Loop (Separate from render to avoid loop issues)
    useEffect(() => {
        const interval = setInterval(() => {
            setEffects(prev => prev.filter(e => Date.now() - e.time < 500));
        }, 500);
        return () => clearInterval(interval);
    }, []);

    // --- Viewport Sync ---
    useEffect(() => {
        // Notify server/logic about visible chunks (optional logic)
        const center = screenToWorld(window.innerWidth / 2, window.innerHeight / 2);
        const gridX = Math.floor(center.x / CELL_SIZE);
        const gridY = Math.floor(center.y / CELL_SIZE);
        updateViewport(gridX, gridY, 5);
    }, [offset, scale]);
    const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
        // Update Mouse Pos tracking
        const rect = canvasRef.current!.getBoundingClientRect();
        const currentMouseX = e.clientX - rect.left;
        const currentMouseY = e.clientY - rect.top;
        if (e.pointerType !== 'touch') {
            mousePos.current = { x: currentMouseX, y: currentMouseY };
        }
        setInputType(e.pointerType as any);

        // Update Pointer Cache
        activePointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

        // --- MULTI-TOUCH GESTURES (2 Fingers) ---
        if (activePointers.current.size === 2) {
            // Cancel Single-Finger Actions
            if (isPaintingRef.current) {
                setIsPainting(false);
                isPaintingRef.current = false;
            }
            if (isPanning) setIsPanning(false);

            const points = Array.from(activePointers.current.values());
            const p1 = points[0];
            const p2 = points[1];

            // 1. PINCH ZOOM
            const dist = Math.hypot(p2.x - p1.x, p2.y - p1.y);
            const center = { x: (p1.x + p2.x) / 2 - rect.left, y: (p1.y + p2.y) / 2 - rect.top };

            if (prevPinchDist.current > 0 && prevPinchCenter.current) {
                const deltaDist = dist - prevPinchDist.current;
                const zoomFactor = deltaDist * 0.005;
                const newScale = Math.max(0.1, Math.min(20, scale + zoomFactor));

                // 2. TRANSLATION (Panning with 2 fingers)
                const dx = center.x - prevPinchCenter.current.x;
                const dy = center.y - prevPinchCenter.current.y;

                // ZOOM TOWARDS POINTER (Offset Correction)
                const worldX = (center.x - offset.x) / scale;
                const worldY = (center.y - offset.y) / scale;

                const newOffsetX = center.x - worldX * newScale + dx;
                const newOffsetY = center.y - worldY * newScale + dy;

                setScale(newScale);
                setOffset({ x: newOffsetX, y: newOffsetY });
            }
            prevPinchDist.current = dist;
            prevPinchCenter.current = center;
            return;
        }

        if (isPanning) {
            // Screen Delta
            const dx = e.clientX - dragStart.x;
            const dy = e.clientY - dragStart.y;

            setOffset({
                x: offsetStart.x + dx,
                y: offsetStart.y + dy
            });
        } else if (activePointers.current.size === 1) {
            // Hover Logic
            const worldPos = screenToWorld(currentMouseX, currentMouseY);
            const cell = getCellFromWorld(worldPos.x, worldPos.y);

            // Update Hover
            if (!hoveredCell || hoveredCell.x !== cell.x || hoveredCell.y !== cell.y) {
                setHoveredCell(cell);
            }

            // Drag Paint with Interpolation (SKETCH)
            // Ensure we are painting and (LMB or Touch contact)
            if (activeTool === 'brush' && (isPaintingRef.current || (isPainting && e.pointerType === 'touch'))) {
                // STRICT CHECK: Only the pointer that STARTED the paint can continue it
                if (paintingPointerId.current !== null && e.pointerId !== paintingPointerId.current) {
                    return;
                }

                // TOUCH GHOST-DOT THRESHOLD:
                // If it's a touch and we haven't started "actually" painting yet, check threshold
                if (e.pointerType === 'touch' && !isPaintingRef.current) {
                    const startPos = activePointers.current.get(e.pointerId);
                    if (startPos) {
                        const dist = Math.hypot(e.clientX - startPos.x, e.clientY - startPos.y);
                        if (dist > 5) { // 5px threshold
                            isPaintingRef.current = true;
                        } else {
                            return; // Wait for more movement
                        }
                    }
                }

                // If using pen, we could use e.pressure here for brush size or opacity in future
                const last = lastPaintedRef.current;
                const newPoints: { x: number, y: number, color: string }[] = [];

                if (last && (last.x !== cell.x || last.y !== cell.y)) {
                    const points = getLinePoints(last.x, last.y, cell.x, cell.y);
                    points.forEach(p => {
                        // Apply brush size to each point in the line
                        const radius = (brushSize - 1) / 2;
                        for (let dx = -Math.floor(radius); dx <= Math.ceil(radius); dx++) {
                            for (let dy = -Math.floor(radius); dy <= Math.ceil(radius); dy++) {
                                if (dx * dx + dy * dy <= radius * radius) {
                                    const px = p.x + dx;
                                    const py = p.y + dy;
                                    if (px >= 0 && px < BOARD_WIDTH && py >= 0 && py < BOARD_HEIGHT) {
                                        newPoints.push({ x: px, y: py, color: selectedColor });
                                    }
                                }
                            }
                        }
                    });
                } else if (!last) {
                    const radius = (brushSize - 1) / 2;
                    for (let dx = -Math.floor(radius); dx <= Math.ceil(radius); dx++) {
                        for (let dy = -Math.floor(radius); dy <= Math.ceil(radius); dy++) {
                            if (dx * dx + dy * dy <= radius * radius) {
                                const px = cell.x + dx;
                                const py = cell.y + dy;
                                if (px >= 0 && px < BOARD_WIDTH && py >= 0 && py < BOARD_HEIGHT) {
                                    newPoints.push({ x: px, y: py, color: selectedColor });
                                }
                            }
                        }
                    }
                }

                if (newPoints.length > 0) {
                    // --- REACTIVE HEAT SYSTEM (Threshold: 1000 px/sec) ---
                    const now = Date.now();
                    const dt = (now - lastHeatUpdate.current) / 1000;
                    lastHeatUpdate.current = now;

                    // INACTIVITY RESET: If 500ms passed without drawing, reset heat entirely
                    if (dt > 0.5) {
                        drawHeat.current = 0;
                    } else {
                        // Regular decay scaled by brush size: larger brush = faster processing allowed
                        // Base: 500 units/sec, scales linearly with area of brush
                        const decayRate = 500 * brushSize;
                        drawHeat.current = Math.max(0, drawHeat.current - (dt * decayRate));
                    }

                    const rateLimitedPoints: typeof newPoints = [];
                    const heatThreshold = 500 * brushSize;
                    const safetyCap = heatThreshold * 3;

                    newPoints.forEach(p => {
                        // Increase heat for every attempted pixel
                        drawHeat.current += 1;

                        let keep = true;
                        if (drawHeat.current > heatThreshold) {
                            // Exponential penalty: lines break into dots
                            const excess = drawHeat.current - heatThreshold;
                            const keepProbability = Math.exp(-excess / (heatThreshold / 3));
                            keep = Math.random() < keepProbability;
                        }

                        if (keep) {
                            rateLimitedPoints.push(p);
                        }
                    });

                    // SAFETY CAP
                    drawHeat.current = Math.min(safetyCap, drawHeat.current);

                    if (rateLimitedPoints.length === 0) return;

                    // COST GUARD: Bulk Addition
                    let incrementalCost = 0;
                    const validNewPoints: { x: number, y: number, color: string }[] = [];

                    rateLimitedPoints.forEach(p => {
                        const key = `${p.x}_${p.y}`;
                        if (!sketchPixels.has(key)) {
                            const pCost = calculatePixelCost(pixels.get(key));
                            if (sketchCost + incrementalCost + pCost + griefPenalty <= balance) {
                                incrementalCost += pCost;
                                validNewPoints.push(p);
                            } else {
                                // LIMIT REACHED
                                setIsPainting(false);
                                isPaintingRef.current = false;
                                showToast("INSUFFICIENT FUNDS", 'error');
                            }
                        }
                    });

                    if (validNewPoints.length > 0) {
                        setSketchPixels(prev => {
                            const next = new Map(prev);
                            validNewPoints.forEach(p => {
                                next.set(`${p.x}_${p.y}`, p.color);
                                addEffect(p.x, p.y, p.color, 300);
                            });

                            // Real-time Griefing Penalty Update
                            const pArray = Array.from(next.entries()).map(([k]) => {
                                const [x, y] = k.split('_').map(Number);
                                return { x, y };
                            });
                            setGriefPenalty(calculateGriefingPenalty(pArray));

                            return next;
                        });
                        setSketchCost(prev => prev + incrementalCost);
                        lastPaintedRef.current = cell;
                    }
                }
            }
        }
    };

    const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
        canvasRef.current?.releasePointerCapture(e.pointerId);
        activePointers.current.delete(e.pointerId);

        if (activePointers.current.size < 2) {
            prevPinchDist.current = -1;
            prevPinchCenter.current = null;
        }

        if (e.pointerId === paintingPointerId.current) {
            paintingPointerId.current = null;
            setIsPainting(false);
            isPaintingRef.current = false;
            lastPaintedRef.current = null;
        }

        setIsPanning(false);
    };

    const handlePointerLeave = (e: React.PointerEvent<HTMLCanvasElement>) => {
        activePointers.current.delete(e.pointerId);
        if (activePointers.current.size < 2) {
            prevPinchDist.current = -1;
            prevPinchCenter.current = null;
        }

        if (e.pointerId === paintingPointerId.current) {
            paintingPointerId.current = null;
            setIsPainting(false);
            isPaintingRef.current = false;
            lastPaintedRef.current = null;
        }

        mousePos.current = null;
        setHoveredCell(null);
        setIsPanning(false);
    };

    const handleWheel = (e: globalThis.WheelEvent) => {
        // Prevent default to stop browser zoom/history navigation
        e.preventDefault();

        // 1. ZOOM: Mouse Scroll (without Shift) OR Pinch
        // We detect touchpad vs mouse: Mouse usually has deltaX = 0 and deltaMode = 0 or 1.
        // Touchpad always has deltaX (even if 0) and high resolution.
        const isTouchpad = Math.abs(e.deltaX) > 0 || (Math.abs(e.deltaY) % 1 !== 0);

        if (e.ctrlKey || (!isTouchpad && !e.shiftKey)) {
            const ZOOM_SPEED = e.ctrlKey ? 0.02 : 0.002;

            // Calculate Dynamic Min Scale
            const padding = 50;
            const fitScaleX = (windowSize.width - padding * 2) / (BOARD_WIDTH * CELL_SIZE);
            const fitScaleY = (windowSize.height - padding * 2) / (BOARD_HEIGHT * CELL_SIZE);
            const MIN_SCALE = Math.min(fitScaleX, fitScaleY, 0.1);
            const MAX_SCALE = 20.0;

            const zoomFactor = Math.exp(-e.deltaY * ZOOM_SPEED);
            let newScale = scale * zoomFactor;

            if (newScale < MIN_SCALE) newScale = MIN_SCALE;
            if (newScale > MAX_SCALE) newScale = MAX_SCALE;

            const rect = canvasRef.current!.getBoundingClientRect();
            const mouseX = e.clientX - rect.left;
            const mouseY = e.clientY - rect.top;

            const worldX = (mouseX - offset.x) / scale;
            const worldY = (mouseY - offset.y) / scale;

            const newOffsetX = mouseX - (worldX * newScale);
            const newOffsetY = mouseY - (worldY * newScale);

            setScale(newScale);
            setOffset({ x: newOffsetX, y: newOffsetY });
        }
        // 2. TWO-FINGER SLIDE / MOUSE WHEEL -> PANNING
        else {
            // Sensitivity Scaling: Touchpads often send many small events. 
            // We use a small multiplier to make movement feel "weightier" and smoother if needed,
            // but for OWOP style, direct 1:1 is usually best.
            // The robotic feel comes from browser axis locking; we can't easily bypass
            // if the browser zeros out deltaX/Y, but we can ensure we set both at once.
            setOffset(prev => ({
                x: prev.x - e.deltaX,
                y: prev.y - e.deltaY
            }));
        }
    };

    // Attach non-passive wheel listener for better control
    useEffect(() => {
        const canvas = canvasRef.current;
        if (!canvas) return;

        // Native event listener to support { passive: false }
        canvas.addEventListener('wheel', handleWheel, { passive: false });

        return () => {
            canvas.removeEventListener('wheel', handleWheel);
        };
    }, [handleWheel]);

    if (!user) {
        return <AuthForms onAuthSuccess={login} />;
    }

    return (
        <div style={{ width: '100vw', height: '100vh', overflow: 'hidden', background: '#0e0e11' }}>
            <Sidebar
                activeTool={activeTool}
                setActiveTool={(tool) => {
                    setActiveTool(tool);
                }}
                balance={balance}
            />

            <canvas
                ref={canvasRef}
                width={windowSize.width}
                height={windowSize.height}
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerUp}
                onPointerLeave={handlePointerLeave}
                // onWheel is now handled by the non-passive ref listener
                className="cursor-none touch-none" // touch-none is critical for disabling browser gestures
                style={{ touchAction: 'none' }}
                onContextMenu={e => e.preventDefault()}
            />

            {/* --- NEW: Top-Right Glass Stack --- */}
            <div className="absolute top-6 right-6 flex flex-col gap-3 items-end z-20 pointer-events-none">
                {/* Status Bar (Online & Coords) */}
                <div className="flex items-center gap-6 px-6 py-2.5 rounded-full bg-gray-950/40 backdrop-blur-2xl border border-white/10 shadow-2xl pointer-events-auto transition-all hover:bg-gray-950/60">
                    <div className="flex items-center gap-2 pr-2 border-r border-white/10 opacity-60">
                        <span className="text-[10px] font-bold text-white/50 tracking-widest uppercase">World</span>
                    </div>

                    {/* Online Users */}
                    <div className="flex items-center gap-2">
                        <div className={`w-2 h-2 rounded-full ${isConnected ? 'bg-green-400 shadow-[0_0_10px_rgba(74,222,128,0.5)]' : 'bg-red-500 animate-pulse'}`}></div>
                        <span className="text-[10px] font-bold text-white/50 tracking-widest whitespace-nowrap uppercase">
                            ONLINE: <span className="text-white">{userCount}</span>
                        </span>
                    </div>

                    <div className="w-px h-4 bg-white/10"></div>

                    {/* Coordinates */}
                    <div className="flex items-center gap-4 font-mono text-[10px] uppercase font-bold tracking-widest text-white/30">
                        <div className="flex items-center gap-2">
                            <span>X</span>
                            <span className="text-white w-8">{hoveredCell?.x ?? '---'}</span>
                        </div>
                        <div className="flex items-center gap-2">
                            <span>Y</span>
                            <span className="text-white w-8">{hoveredCell?.y ?? '---'}</span>
                        </div>
                    </div>
                </div>

                {/* Balance & Tools Row */}
                <div className="flex gap-3 pointer-events-auto">
                    {/* Tools Tray */}
                    <div className="bg-gray-950/40 backdrop-blur-2xl border border-white/10 rounded-2xl p-1.5 shadow-2xl flex gap-1 items-center">
                        {[
                            { id: 'brush', icon: <img src="/pincel.png" className="w-6 h-6 object-contain" alt="Brush" />, label: 'Brush' },
                            { id: 'fill', icon: <img src="/balde.png" className="w-6 h-6 object-contain" alt="Fill" />, label: 'Fill' },
                            { id: 'bomb', icon: <span className="text-xl">💣</span>, label: 'Bomb (128)' },
                        ].map(t => (
                            <button
                                key={t.id}
                                onClick={() => {
                                    if (activeTool === t.id && (t.id === 'brush' || t.id === 'fill')) {
                                        setIsSliderOpen(!isSliderOpen);
                                    } else {
                                        setActiveTool(t.id as any);
                                        setIsSliderOpen(t.id === 'brush' || t.id === 'fill');
                                    }
                                }}
                                className={`w-10 h-10 rounded-xl flex items-center justify-center transition-all ${activeTool === t.id ? 'bg-white/20 text-white shadow-lg border border-white/10' : 'text-white/40 hover:bg-white/5 hover:text-white/60'}`}
                                title={t.label}
                            >
                                {t.icon}
                            </button>
                        ))}
                    </div>

                    {/* Balance Pill */}
                    <div className={`flex items-center gap-3 px-5 py-2.5 rounded-2xl backdrop-blur-2xl border transition-all duration-300 ${balance === 0 ? 'bg-red-500/10 border-red-500/20 shadow-[0_0_20px_rgba(239,68,68,0.1)]' : 'bg-gray-950/40 border-white/10 shadow-2xl'}`}>
                        <div className={`w-4 h-4 rounded-full border transition-all ${balance === 0 ? 'bg-red-500 border-red-300' : 'bg-yellow-400 border-yellow-200 shadow-[0_0_10px_rgba(250,204,21,0.4)]'}`}></div>
                        <span className={`font-mono font-bold text-xl leading-none tracking-tighter ${balance === 0 ? 'text-red-300' : 'text-white'}`}>{balance}</span>
                    </div>
                </div>

                {/* Tool Settings Slider */}
                {isSliderOpen && (activeTool === 'brush' || activeTool === 'fill') && (
                    <div className="bg-gray-950/60 backdrop-blur-3xl border border-white/10 rounded-2xl p-4 shadow-3xl w-64 pointer-events-auto animate-in slide-in-from-top-2 duration-300">
                        <div className="flex justify-between items-center mb-3">
                            <span className="text-[10px] font-black text-white/40 uppercase tracking-widest">
                                {activeTool === 'brush' ? 'Brush Size' : 'Fill Speed'}
                            </span>
                            <span className="text-white font-mono text-xs font-bold">
                                {activeTool === 'brush' ? `${brushSize}px` : `${fillSpeed}%`}
                            </span>
                        </div>
                        <input
                            type="range"
                            min={activeTool === 'brush' ? 1 : 1}
                            max={activeTool === 'brush' ? 10 : 100}
                            value={activeTool === 'brush' ? brushSize : fillSpeed}
                            onChange={(e) => {
                                const val = parseInt(e.target.value);
                                if (activeTool === 'brush') setBrushSize(val);
                                else if (activeTool === 'fill') setFillSpeed(val);
                            }}
                            className="w-full h-1.5 bg-white/10 rounded-lg appearance-none cursor-pointer accent-yellow-400"
                        />
                        <div className="flex justify-between mt-2 text-[8px] font-bold text-white/20 uppercase">
                            <span>{activeTool === 'brush' ? 'Small' : 'Slow'}</span>
                            <span>{activeTool === 'brush' ? 'Massive' : 'Instant'}</span>
                        </div>
                    </div>
                )}

                {/* My Drawings Toggle */}
                <div className="pointer-events-auto mt-2">
                    <button
                        onClick={() => setShowMyDrawings(!showMyDrawings)}
                        className={`w-full px-4 py-2 rounded-xl text-xs font-bold uppercase tracking-wider transition-all border border-white/10 ${showMyDrawings ? 'bg-blue-500 text-white shadow-lg shadow-blue-500/20' : 'bg-gray-900/80 text-white/60 hover:bg-gray-900 hover:text-white'}`}
                    >
                        {showMyDrawings ? 'Show All' : 'My Drawings'}
                    </button>
                </div>

                {/* Admin Dashboard */}
                <div className="pointer-events-auto mt-2">
                    <AdminDashboard
                        onAddCoins={adminAddCoins}
                        onPurgeAll={adminPurgeAll}
                    />
                </div>
            </div>

            {/* --- Horizontal Palette (Bottom Center) --- */}
            <div className="absolute bottom-8 left-1/2 -translate-x-1/2 p-2 rounded-2xl bg-gray-950/40 backdrop-blur-2xl border border-white/10 shadow-2xl flex items-center gap-2 z-20">
                <div className="flex items-center gap-1.5 px-2">
                    {PROPER_COLORS.map(color => (
                        <button
                            key={color}
                            onClick={() => setSelectedColor(color)}
                            className={`w-6 h-6 rounded-lg transition-all hover:scale-110 active:scale-90 ${selectedColor === color ? 'ring-2 ring-white ring-offset-2 ring-offset-black scale-110' : 'opacity-80 hover:opacity-100'}`}
                            style={{ backgroundColor: color }}
                        />
                    ))}

                    {/* Custom Color */}
                    <div className="w-6 h-6 rounded-lg overflow-hidden relative cursor-pointer hover:scale-110 transition-transform">
                        <input
                            type="color"
                            value={selectedColor}
                            onChange={(e) => setSelectedColor(e.target.value)}
                            className="absolute inset-0 w-10 h-10 -m-2 cursor-pointer opacity-0"
                        />
                        <div className="w-full h-full flex items-center justify-center bg-white/5 text-white/40 text-sm font-bold border border-white/10">
                            +
                        </div>
                    </div>
                </div>
            </div>

            {/* --- NEW: Sketch Confirmation Menu (FAB style) --- */}
            {sketchPixels.size > 0 && (
                <div className="absolute bottom-24 left-1/2 -translate-x-1/2 flex items-center gap-4 animate-in slide-in-from-bottom-4 duration-300 z-30">
                    <div className="bg-gray-900/90 backdrop-blur-xl border border-white/20 rounded-2xl p-4 shadow-2xl flex items-center gap-6">
                        <div className="flex flex-col gap-3">
                            <div>
                                <span className="text-[10px] text-gray-400 font-bold uppercase tracking-widest">Sketch Active</span>
                                <div className="flex items-center gap-2">
                                    <span className="text-white font-mono font-bold text-xl">{sketchPixels.size} <span className="text-xs text-white/50 font-normal">Pixels</span></span>
                                    <span className="text-white/20">|</span>
                                    <span className="text-yellow-400 font-mono font-bold">Total Cost: {sketchCost + griefPenalty} ●</span>
                                    {griefPenalty > 0 && (
                                        <span className="text-red-500 text-[10px] font-black animate-pulse uppercase">⚠️ Griefing Penalty Added</span>
                                    )}
                                </div>
                            </div>

                            <div className="flex gap-2">
                                <input
                                    type="text"
                                    placeholder="Desc (Max 20)"
                                    maxLength={20}
                                    value={metadata.description}
                                    onChange={e => setMetadata(prev => ({ ...prev, description: e.target.value }))}
                                    className="bg-black/20 text-white text-xs border border-white/10 rounded-lg px-2 py-1.5 focus:outline-none focus:border-white/30 w-32 placeholder-white/30"
                                />
                                <input
                                    type="text"
                                    placeholder="Link (Optional)"
                                    value={metadata.link}
                                    onChange={e => setMetadata(prev => ({ ...prev, link: e.target.value }))}
                                    className="bg-black/20 text-white text-xs border border-white/10 rounded-lg px-2 py-1.5 focus:outline-none focus:border-white/30 w-32 placeholder-white/30"
                                />
                            </div>
                        </div>

                        <div className="flex gap-2">
                            <button
                                onClick={() => {
                                    setSketchPixels(new Map());
                                    setSketchCost(0);
                                    setGriefPenalty(0);
                                    setMetadata({ description: '', link: '' });
                                }}
                                className="bg-red-500/20 hover:bg-red-500/40 text-red-100 px-6 py-3 rounded-xl font-bold transition-all flex items-center gap-2 border border-red-500/30"
                            >
                                ✕ Discard
                            </button>
                            <button
                                onClick={() => {
                                    if (sketchPixels.size === 0) return;

                                    const pixelsToBatch = Array.from(sketchPixels.entries()).map(([key, color]) => {
                                        const [x, y] = key.split('_').map(Number);
                                        return { x, y, color };
                                    });

                                    // 1. Min Size Limit Check (8x8)
                                    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
                                    pixelsToBatch.forEach(p => {
                                        if (p.x < minX) minX = p.x;
                                        if (p.x > maxX) maxX = p.x;
                                        if (p.y < minY) minY = p.y;
                                        if (p.y > maxY) maxY = p.y;
                                    });

                                    const width = maxX - minX + 1;
                                    const height = maxY - minY + 1;

                                    if (width < 8 || height < 8) {
                                        showToast("El dibujo es demasiado pequeño. El tamaño mínimo permitido es 8x8 píxeles.", 'error');
                                        return;
                                    }

                                    const total = sketchCost + griefPenalty;
                                    if (balance < total) {
                                        showToast("INSUFFICIENT FUNDS", 'error');
                                        return;
                                    }

                                    setSketchPixels(new Map());
                                    setSketchCost(0);
                                    setGriefPenalty(0);
                                    const metaToSend = { ...metadata };
                                    setMetadata({ description: '', link: '' });

                                    placePixelsBatch(pixelsToBatch, griefPenalty, metaToSend);
                                }}
                                className="bg-green-500 hover:bg-green-400 text-black px-6 py-3 rounded-xl font-bold transition-all shadow-lg shadow-green-500/20 flex items-center gap-2 scale-105"
                            >
                                ✓ Submit & Pay
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* My Drawings Panel */}
            {showMyDrawings && (
                <div className="absolute top-24 left-6 w-80 max-h-[70vh] overflow-y-scroll bg-gray-900/95 backdrop-blur-xl border border-white/10 rounded-2xl p-4 shadow-2xl z-40 animate-in slide-in-from-left-4">
                    <h3 className="text-sm font-bold text-white uppercase tracking-widest mb-4 sticky top-0 bg-gray-900/95 py-2 z-10 border-b border-white/10">My Blueprints</h3>
                    <div className="flex flex-col gap-3">
                        {myBlueprints.length === 0 ? (
                            <div className="text-white/40 text-xs italic text-center py-4">No drawings yet.</div>
                        ) : (
                            myBlueprints.map((bp: any) => (
                                <div key={bp.id} className="bg-white/5 rounded-xl p-3 border border-white/5 hover:bg-white/10 transition-colors">
                                    <div className="flex justify-between items-start mb-2">
                                        <div className="text-xs font-mono text-gray-400">{bp.id.substr(0, 8)}...</div>
                                        <div className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full ${bp.status === 'active' ? 'bg-green-500/20 text-green-400' : bp.status === 'destroyed' ? 'bg-red-500/20 text-red-400' : 'bg-yellow-500/20 text-yellow-400'}`}>
                                            {bp.status}
                                        </div>
                                    </div>
                                    {bp.description && <div className="text-sm text-white font-medium mb-1">{bp.description}</div>}
                                    <div className="text-[10px] text-gray-500 flex gap-2">
                                        <span>Pixels: {bp.totalPixels}</span>
                                        <span>Damaged: {bp.damagedPixels}</span>
                                    </div>
                                    <div className="mt-2 text-xs font-bold">
                                        Integrity: <span className={bp.integrity < 50 ? 'text-red-500' : 'text-green-400'}>{bp.integrity}%</span>
                                    </div>
                                    {bp.damagedPixels > 0 && bp.status !== 'destroyed' && (
                                        <button
                                            onClick={() => {
                                                if (balance < bp.damagedPixels) {
                                                    setToastMessage({ text: 'Insufficient Funds', type: 'error' });
                                                    setTimeout(() => setToastMessage(null), 3000);
                                                } else {
                                                    repairBlueprint(bp.id);
                                                }
                                            }}
                                            className="mt-3 w-full bg-yellow-500/20 hover:bg-yellow-500/30 text-yellow-400 text-xs font-bold py-2 rounded-lg transition-all border border-yellow-500/20"
                                        >
                                            Repair ({bp.damagedPixels} coins)
                                        </button>
                                    )}
                                </div>
                            ))
                        )}
                    </div>
                </div>
            )}

            {/* Explosions Overlay */}
            {explosions.map(exp => {
                const screenPos = worldToScreen(exp.x, exp.y);
                // 8 tiles wide * scale
                const size = 8 * scale;

                return (
                    <div
                        key={exp.id}
                        className="absolute pointer-events-none animate-explosion z-50 rounded-full shadow-[0_0_50px_rgba(255,100,0,0.8)] mix-blend-screen"
                        style={{
                            left: (screenPos.x + scale / 2) - (size / 2),
                            top: (screenPos.y + scale / 2) - (size / 2),
                            width: size,
                            height: size,
                        }}
                    >
                        <div className="w-full h-full bg-orange-500 blur-xl opacity-50 absolute animate-pulse"></div>
                    </div>
                );
            })}

            {/* Hover Tooltip */}
            {hoveredCell && (
                <div className="absolute bottom-6 left-6 pointer-events-none bg-gray-950/90 p-4 rounded-xl border border-white/10 backdrop-blur-md shadow-2xl z-40 max-w-xs animate-in fade-in slide-in-from-bottom-2 duration-200">
                    <div className="text-[10px] font-bold text-gray-500 uppercase tracking-widest mb-1">Pixel Info</div>
                    <div className="font-mono text-xs text-white/50 mb-2">X: {hoveredCell.x} <span className="text-white/20">|</span> Y: {hoveredCell.y}</div>
                    {(() => {
                        const pixel = pixels.get(`${hoveredCell.x}_${hoveredCell.y}`);
                        if (!pixel) return <div className="text-gray-500 italic text-xs">Empty Space</div>;

                        const bp = pixel.blueprintId ? blueprintsCache.get(pixel.blueprintId) : null;
                        return (
                            <div className="flex flex-col gap-1">
                                <div className="text-xs text-white">Owner: <span className="font-bold text-yellow-400">{pixel.ownerId === user?.id ? 'You' : (pixel.ownerId || 'Unknown')}</span></div>
                                {bp && (
                                    <div className="border-t border-white/10 pt-2 mt-1 flex flex-col gap-1">
                                        <div className="text-xs font-bold text-blue-400">Blueprint: {bp.id.substr(0, 8)}...</div>
                                        {bp.description && <div className="text-white text-sm font-medium">"{bp.description}"</div>}
                                        {bp.link && bp.is_link_active !== false && <div className="text-blue-400 text-[10px] underline break-all">{bp.link}</div>}
                                        <div className="flex justify-between items-center mt-1">
                                            <div className="text-[10px] text-gray-400">Integrity</div>
                                            <div className={`text-xs font-bold ${bp.integrity < 50 ? 'text-red-500' : 'text-green-400'}`}>{bp.integrity}%</div>
                                        </div>
                                        {bp.integrity < 100 && pixel.ownerId === socketId && (
                                            <div className="text-[9px] text-yellow-500 font-bold animate-pulse mt-0.5">REPAIR NEEDED</div>
                                        )}
                                    </div>
                                )}
                            </div>
                        );
                    })()}
                </div>
            )}

            {/* Minimalist Toast */}
            {toastMessage && (
                <div className="absolute top-12 left-1/2 -translate-x-1/2 z-50 pointer-events-none animate-in fade-in slide-in-from-top-2 duration-300">
                    <div className="bg-gray-950/90 text-white px-6 py-3 rounded-full shadow-2xl backdrop-blur-md border border-white/10 flex items-center gap-3">
                        {toastMessage.type === 'error' && <span className="text-red-400 text-lg">⚠️</span>}
                        <span className="text-xs font-bold tracking-widest uppercase text-white/90">{toastMessage.text}</span>
                    </div>
                </div>
            )}
        </div>
    );
}
