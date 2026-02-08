"use client";

import React, { useState } from 'react';

interface AdminDashboardProps {
    onAddCoins: (amount: number) => void;
    onPurgeAll: () => void;
}

export default function AdminDashboard({ onAddCoins, onPurgeAll }: AdminDashboardProps) {
    const [coinAmount, setCoinAmount] = useState(100);
    const [isExpanded, setIsExpanded] = useState(true);

    if (!isExpanded) {
        return (
            <button
                onClick={() => setIsExpanded(true)}
                className="bg-gray-900/60 backdrop-blur-xl border border-white/10 p-3 rounded-2xl shadow-2xl hover:bg-gray-800/80 transition-all group"
            >
                <span className="text-xl group-hover:scale-110 transition-transform inline-block">⚡</span>
            </button>
        );
    }

    return (
        <div className="bg-gray-950/60 backdrop-blur-2xl border border-white/10 p-5 rounded-3xl shadow-2xl w-72 animate-in slide-in-from-right-4 duration-300">
            <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-2">
                    <span className="text-yellow-500 text-lg">⚡</span>
                    <h3 className="text-white font-bold text-sm tracking-tight">Admin Dashboard</h3>
                </div>
                <button
                    onClick={() => setIsExpanded(false)}
                    className="text-white/20 hover:text-white transition-colors text-xs"
                >
                    Hide
                </button>
            </div>

            <div className="space-y-4">
                {/* Coin Injection */}
                <div className="p-3 rounded-2xl bg-white/5 border border-white/5">
                    <label className="text-[10px] uppercase font-bold text-white/30 tracking-widest block mb-2">Coin Injection</label>
                    <div className="flex gap-2">
                        <input
                            type="number"
                            value={coinAmount}
                            onChange={(e) => setCoinAmount(Number(e.target.value))}
                            className="bg-black/40 border border-white/10 rounded-xl px-3 py-1.5 text-white text-sm w-full focus:outline-none focus:border-yellow-500/40 transition-all font-mono"
                        />
                        <button
                            onClick={() => onAddCoins(coinAmount)}
                            className="bg-yellow-500 hover:bg-yellow-400 text-black px-4 py-1.5 rounded-xl font-bold text-xs transition-all active:scale-95"
                        >
                            + Add
                        </button>
                    </div>
                </div>

                {/* System Actions */}
                <div className="grid grid-cols-1 gap-2">
                    <button
                        onClick={() => {
                            if (confirm("CATACLYSM: Are you sure? This wiped EVERYTHING.")) {
                                onPurgeAll();
                            }
                        }}
                        className="w-full py-2.5 px-4 rounded-xl bg-red-500/10 hover:bg-red-500/20 border border-red-500/20 text-red-400 text-xs font-bold transition-all flex items-center justify-center gap-2"
                    >
                        <span>☢</span> PURGE ALL (CATACLYSM)
                    </button>

                    <button className="w-full py-2.5 px-4 rounded-xl bg-white/5 border border-white/5 text-white/30 text-xs font-bold cursor-not-allowed italic">
                        Expand World (Coming Soon)
                    </button>
                </div>
            </div>

            <div className="mt-4 pt-4 border-t border-white/5 text-[9px] text-white/20 text-center uppercase tracking-[0.2em] font-medium">
                Deepmind Antigravity OS
            </div>
        </div>
    );
}
