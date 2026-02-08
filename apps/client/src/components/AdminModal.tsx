import React, { useState } from 'react';

interface AdminModalProps {
    isOpen: boolean;
    onClose: () => void;
    onAddCoins: (amount: number) => void;
    onPurgeAll: () => void;
}

export default function AdminModal({ isOpen, onClose, onAddCoins, onPurgeAll }: AdminModalProps) {
    const [coinAmount, setCoinAmount] = useState(100);

    if (!isOpen) return null;

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm animate-in fade-in duration-200">
            {/* Modal Content */}
            <div className="bg-gray-900 border border-white/10 p-6 rounded-2xl shadow-2xl w-full max-w-md transform transition-all scale-100 relative">

                {/* Close Button */}
                <button
                    onClick={onClose}
                    className="absolute top-4 right-4 text-gray-500 hover:text-white transition-colors"
                >
                    ✕
                </button>

                {/* Header */}
                <div className="mb-6">
                    <h2 className="text-2xl font-bold text-white tracking-tight flex items-center gap-2">
                        <span className="text-yellow-500">⚡</span> Admin Console
                    </h2>
                    <p className="text-gray-400 text-sm">Manage game economy & world state</p>
                </div>

                {/* Economy Section */}
                <div className="space-y-4">
                    <div className="bg-white/5 p-4 rounded-xl border border-white/5 hover:border-white/10 transition-colors">
                        <label className="block text-xs uppercase tracking-wider text-gray-500 font-bold mb-3">
                            Coin Injection
                        </label>
                        <div className="flex gap-3">
                            <input
                                type="number"
                                value={coinAmount}
                                onChange={(e) => setCoinAmount(Number(e.target.value))}
                                className="bg-black/50 border border-white/10 rounded-lg px-4 py-2 text-white w-full focus:outline-none focus:border-yellow-500/50 transition-colors"
                            />
                            <button
                                onClick={() => {
                                    onAddCoins(coinAmount);
                                    const btn = document.getElementById('add-coins-btn');
                                    if (btn) {
                                        const original = btn.innerText;
                                        btn.innerText = '✓ Added!';
                                        btn.classList.add('bg-green-500');
                                        setTimeout(() => {
                                            btn.innerText = original;
                                            btn.classList.remove('bg-green-500');
                                        }, 1500);
                                    }
                                }}
                                id="add-coins-btn"
                                className="bg-yellow-500 hover:bg-yellow-400 text-black font-bold px-6 py-2 rounded-lg transition-all active:scale-95 whitespace-nowrap"
                            >
                                + Add
                            </button>
                        </div>
                    </div>

                    {/* Quick Actions */}
                    <div className="grid grid-cols-2 gap-3">
                        <button
                            onClick={() => {
                                if (confirm("CATACLYSM: Are you sure you want to PURGE ALL pixels and parcels? This cannot be undone.")) {
                                    onPurgeAll();
                                    onClose();
                                }
                            }}
                            className="bg-red-500/10 hover:bg-red-500/20 border border-red-500/20 text-red-400 py-3 rounded-xl text-sm font-medium transition-colors"
                        >
                            Purge All (Cataclysm)
                        </button>
                        <button className="bg-blue-500/10 hover:bg-blue-500/20 border border-blue-500/20 text-blue-400 py-3 rounded-xl text-sm font-medium transition-colors opacity-50 cursor-not-allowed">
                            Expand Board (WIP)
                        </button>
                    </div>
                </div>

                {/* Footer */}
                <div className="mt-6 pt-4 border-t border-white/5 text-center">
                    <button
                        onClick={onClose}
                        className="text-gray-500 hover:text-white text-sm transition-colors"
                    >
                        Close Console
                    </button>
                </div>
            </div>
        </div>
    );
}
