'use client';

import React, { useState } from 'react';

interface TimeLapseSliderProps {
    onTimeChange: (date: Date) => void;
}

export const TimeLapseSlider: React.FC<TimeLapseSliderProps> = ({ onTimeChange }) => {
    // Range: Last 24 hours for demo
    const now = new Date().getTime();
    const start = now - (24 * 60 * 60 * 1000);
    const [value, setValue] = useState(now);

    const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const val = Number(e.target.value);
        setValue(val);
        onTimeChange(new Date(val));
    };

    return (
        <div className="fixed bottom-4 left-1/2 -translate-x-1/2 bg-gray-900 border border-gray-700 p-4 rounded-xl shadow-2xl flex flex-col items-center w-96 gap-2">
            <h3 className="text-yellow-500 font-mono text-xs uppercase tracking-widest">Time-Flow Regulator</h3>
            <input
                type="range"
                min={start}
                max={now}
                value={value}
                onChange={handleChange}
                className="w-full h-2 bg-gray-700 rounded-lg appearance-none cursor-pointer accent-yellow-500"
            />
            <div className="text-xs text-gray-400 font-mono">
                {new Date(value).toLocaleString()}
            </div>
        </div>
    );
};
