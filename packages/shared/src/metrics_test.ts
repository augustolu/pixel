
import { calculateGriefingPenalty } from './economics';

const makeLine = (x1: number, y1: number, x2: number, y2: number) => {
    const pixels = [];
    const dx = Math.abs(x2 - x1);
    const dy = Math.abs(y2 - y1);
    const sx = (x1 < x2) ? 1 : -1;
    const sy = (y1 < y2) ? 1 : -1;
    let err = dx - dy;

    let x = x1;
    let y = y1;

    while (true) {
        pixels.push({ x, y });
        if (x === x2 && y === y2) break;
        const e2 = 2 * err;
        if (e2 > -dy) { err -= dy; x += sx; }
        if (e2 < dx) { err += dx; y += sy; }
    }
    return pixels;
};

const runTest = (name: string, pixels: { x: number, y: number }[]) => {
    const penalty = calculateGriefingPenalty(pixels);
    console.log(`Test: ${name}`);
    console.log(`  Pixels: ${pixels.length}`);
    const minX = Math.min(...pixels.map(p => p.x));
    const maxX = Math.max(...pixels.map(p => p.x));
    const minY = Math.min(...pixels.map(p => p.y));
    const maxY = Math.max(...pixels.map(p => p.y));
    const width = maxX - minX;
    const height = maxY - minY;
    console.log(`  Bounds: ${width}x${height}`);
    console.log(`  Penalty: ${penalty}`);
    console.log('---');
};

const verticalLine = makeLine(0, 0, 0, 100);
runTest('Vertical Line (100px)', verticalLine);

const diagonalLine = makeLine(0, 0, 100, 100);
runTest('Diagonal Line (100px)', diagonalLine);

// X Shape
const part1 = makeLine(0, 0, 100, 100);
const part2 = makeLine(0, 100, 100, 0);
const xShape = [...part1, ...part2];
// Note: duplicate center pixel doesn't matter for bounding box/length count logic in current impl (length counts dups?)
// impl uses pixels.length directly. So dups count against ratio (makes it denser).
runTest('X Shape (100x100)', xShape);

// House Outline (approx)
const floor = makeLine(0, 100, 100, 100);
const left = makeLine(0, 100, 0, 50);
const right = makeLine(100, 100, 100, 50);
const roof1 = makeLine(0, 50, 50, 0);
const roof2 = makeLine(50, 0, 100, 50);
const house = [...floor, ...left, ...right, ...roof1, ...roof2];
runTest('House Outline', house);
