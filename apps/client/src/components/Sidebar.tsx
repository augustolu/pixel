"use client";

import React, { useState } from 'react';

interface SidebarProps {
    activeTool: 'brush' | 'fill' | 'bomb';
    setActiveTool: (tool: 'brush' | 'fill' | 'bomb') => void;
    balance: number;
}

export default function Sidebar({ activeTool, setActiveTool, balance }: SidebarProps) {
    const [isOpen, setIsOpen] = useState(false);

    interface MenuItem {
        id: string;
        label: string;
        icon: string;
        description: string;
        disabled?: boolean;
        tool?: SidebarProps['activeTool'];
    }

    const menuItems: MenuItem[] = [
        { id: 'account', label: 'Cuenta', icon: '👤', description: 'Próximamente', disabled: true },
    ];

    return (
        <>
            {/* Hamburger Trigger */}
            <button
                onClick={() => setIsOpen(!isOpen)}
                className="absolute top-6 left-6 z-50 p-3 rounded-2xl bg-gray-950/40 backdrop-blur-2xl border border-white/10 shadow-2xl hover:bg-gray-900/60 transition-all active:scale-95 group"
            >
                <div className="w-6 h-5 flex flex-col justify-between items-center">
                    <span className={`w-full h-0.5 bg-white/80 rounded-full transition-all duration-300 ${isOpen ? 'rotate-45 translate-y-2' : ''}`}></span>
                    <span className={`w-full h-0.5 bg-white/80 rounded-full transition-all duration-300 ${isOpen ? 'opacity-0 scale-x-0' : ''}`}></span>
                    <span className={`w-full h-0.5 bg-white/80 rounded-full transition-all duration-300 ${isOpen ? '-rotate-45 -translate-y-2.5' : ''}`}></span>
                </div>
            </button>

            {/* Sidebar Panel */}
            <div className={`fixed top-0 left-0 h-full w-80 z-40 bg-gray-950/60 backdrop-blur-3xl border-r border-white/10 shadow-[20px_0_50px_rgba(0,0,0,0.5)] transition-all duration-500 ease-[cubic-bezier(0.23,1,0.32,1)] ${isOpen ? 'translate-x-0' : '-translate-x-full'}`}>
                <div className="flex flex-col h-full p-8 pt-24 gap-8">
                    {/* Header */}
                    <div>
                        <h2 className="text-2xl font-black text-white tracking-tighter uppercase italic">PIXEL<span className="text-yellow-400">FRONTIER</span></h2>
                        <p className="text-[10px] text-white/30 font-bold uppercase tracking-widest mt-1">v.0.1.0 Alpha Access</p>
                    </div>

                    <div className="h-px w-full bg-gradient-to-r from-white/10 to-transparent"></div>

                    {/* Navigation */}
                    <nav className="flex flex-col gap-2">
                        {menuItems.map((item) => (
                            <button
                                key={item.id}
                                disabled={item.disabled}
                                onClick={() => {
                                    if (item.tool) setActiveTool(item.tool as any);
                                    if (item.id !== 'tools') setIsOpen(false);
                                }}
                                className={`flex items-center gap-4 p-4 rounded-2xl border transition-all duration-300 text-left group ${(item.tool === activeTool)
                                    ? 'bg-white/10 border-white/20 shadow-xl'
                                    : 'bg-transparent border-transparent hover:bg-white/5 disabled:opacity-30 disabled:hover:bg-transparent'
                                    }`}
                            >
                                <span className="text-2xl group-hover:scale-110 transition-transform">{item.icon}</span>
                                <div className="flex flex-col">
                                    <span className="text-sm font-bold text-white uppercase tracking-tight">{item.label}</span>
                                    <span className="text-[10px] text-white/40 font-medium">{item.description}</span>
                                </div>
                                {item.tool === activeTool && (
                                    <div className="ml-auto w-1.5 h-1.5 rounded-full bg-yellow-400 shadow-[0_0_10px_rgba(250,204,21,0.5)]"></div>
                                )}
                            </button>
                        ))}
                    </nav>

                    {/* Statistics Mini-Card */}
                    <div className="mt-auto p-5 rounded-3xl bg-white/5 border border-white/10 flex flex-col gap-3">
                        <div className="flex justify-between items-center">
                            <span className="text-[9px] font-bold text-white/30 uppercase tracking-widest">Balance actual</span>
                            <span className="text-yellow-400 font-mono font-bold">{balance} ●</span>
                        </div>
                        <div className="h-1.5 w-full bg-white/5 rounded-full overflow-hidden">
                            <div className="h-full bg-yellow-400 rounded-full" style={{ width: '40%' }}></div>
                        </div>
                    </div>
                </div>
            </div>

            {/* Overlay click to close */}
            {isOpen && (
                <div
                    onClick={() => setIsOpen(false)}
                    className="fixed inset-0 z-30 bg-black/20 backdrop-sm animate-in fade-in duration-500"
                ></div>
            )}
        </>
    );
}
