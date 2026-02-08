'use client';

import React, { useState } from 'react';
import { useGameSocket } from '../../hooks/useGameSocket';

export default function AdminPage() {
    const { adminAddCoins, balance } = useGameSocket();
    const [stats, setStats] = useState({ width: 1080, height: 2160 });
    const [logs, setLogs] = useState<string[]>([]);
    const [coinAmount, setCoinAmount] = useState(100);

    const addLog = (msg: string) => setLogs(prev => [msg, ...prev].slice(0, 10));

    const triggerAddCoins = () => {
        addLog(`Injecting ${coinAmount} coins...`);
        adminAddCoins(coinAmount);
    };

    const triggerExpand = () => {
        addLog('Expanding world not implemented in this demo...');
    };

    const triggerClear = () => {
        addLog('Purge not implemented in this demo...');
    };

    return (
        <div className="min-h-screen bg-gray-900 text-white p-8 font-mono">
            <h1 className="text-3xl font-bold mb-6 text-red-500">GOD MODE: Admin Dashboard</h1>
            {/* TODO: Admin Tasks */}
            {/* - [x] UX: Reposition Status UI to Top-Right (Online Count, Coords, Coins) */}
            {/* - [x] ADMIN: Implement Dedicated Admin Dashboard Panel */}
            {/* - [x] PERF: Effects LOD & Frustum Culling (Optimization) */}
            {/* - [/] PERF: Reactive Drawing Heat System (1000 px/sec exponential penalty) */}

            <div className="grid grid-cols-2 gap-6">

                {/* Economy Tools */}
                <div className="bg-gray-800 p-6 rounded-lg border border-gray-700">
                    <h2 className="text-xl mb-4 text-yellow-400">Economy Injection</h2>
                    <div className="flex gap-4 items-end">
                        <div>
                            <label className="block text-xs mb-1 text-gray-400">Amount</label>
                            <input
                                type="number"
                                value={coinAmount}
                                onChange={(e) => setCoinAmount(Number(e.target.value))}
                                className="bg-gray-700 border border-gray-600 rounded p-2 text-white w-32"
                            />
                        </div>
                        <button
                            onClick={triggerAddCoins}
                            className="bg-yellow-600 hover:bg-yellow-700 px-4 py-2 rounded shadow-lg transition-transform active:scale-95 text-yellow-100 font-bold"
                        >
                            💰 Add {coinAmount} Coins
                        </button>
                    </div>
                    <div className="mt-4 text-sm text-gray-400">
                        Current Session Balance: <span className="text-yellow-400 font-bold">{balance}</span>
                    </div>
                </div>

                {/* Actions */}
                <div className="bg-gray-800 p-6 rounded-lg border border-gray-700">
                    <h2 className="text-xl mb-4">Cataclysm Tools</h2>
                    <div className="flex gap-4">
                        <button
                            onClick={triggerExpand}
                            className="bg-green-600 hover:bg-green-700 px-4 py-2 rounded shadow-lg transition-transform active:scale-95 opacity-50 cursor-not-allowed"
                        >
                            🌍 Expand Boundaries
                        </button>
                        <button
                            onClick={triggerClear}
                            className="bg-red-600 hover:bg-red-700 px-4 py-2 rounded shadow-lg transition-transform active:scale-95 opacity-50 cursor-not-allowed"
                        >
                            🧹 Purge Zone
                        </button>
                    </div>
                </div>
            </div>

            {/* Logs from the Void */}
            <div className="mt-8 bg-black p-4 rounded-lg h-64 overflow-y-auto border border-gray-800 font-code">
                <h3 className="text-gray-500 mb-2 uppercase text-xs tracking-wider">System Logs</h3>
                {logs.map((log, i) => (
                    <div key={i} className="text-sm border-l-2 border-green-500 pl-2 mb-1">
                        <span className="text-green-500">[{new Date().toLocaleTimeString()}]</span> {log}
                    </div>
                ))}
            </div>

            <a href="/" className="fixed bottom-4 right-4 text-blue-400 hover:text-blue-300 underline">Back to Game</a>
        </div>
    );
}
