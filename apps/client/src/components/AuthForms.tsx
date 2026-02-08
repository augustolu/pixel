import React, { useState } from 'react';

interface AuthFormsProps {
    onAuthSuccess: (token: string, user: any) => void;
}

export const AuthForms: React.FC<AuthFormsProps> = ({ onAuthSuccess }) => {
    const [isLogin, setIsLogin] = useState(true);
    const [username, setUsername] = useState('');
    const [password, setPassword] = useState('');
    const [error, setError] = useState('');

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setError('');

        const endpoint = isLogin ? '/auth/login' : '/auth/register';
        try {
            console.log(`[Auth] Request: POST ${endpoint}`, { username });
            const res = await fetch(`http://localhost:3001${endpoint}`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ username, password })
            });

            console.log(`[Auth] Response status: ${res.status}`);
            let data;
            const contentType = res.headers.get('content-type');
            if (contentType && contentType.includes('application/json')) {
                data = await res.json();
            } else {
                const text = await res.text();
                console.error('[Auth] Received non-JSON response:', text);
                throw new Error('Server returned non-JSON response');
            }
            if (!res.ok) {
                throw new Error(data.error || 'Something went wrong');
            }

            onAuthSuccess(data.token, data.user);
        } catch (err: any) {
            console.error('[Auth Error]', err);
            setError(err.message);
        }
    };

    return (
        <div style={{
            position: 'fixed',
            top: '50%',
            left: '50%',
            transform: 'translate(-50%, -50%)',
            background: '#1a1b1e',
            padding: '2rem',
            borderRadius: '8px',
            boxShadow: '0 4px 20px rgba(0,0,0,0.5)',
            zIndex: 1000,
            width: '300px',
            color: 'white',
            fontFamily: 'sans-serif'
        }}>
            <h2 style={{ marginTop: 0, textAlign: 'center' }}>{isLogin ? 'Login' : 'Register'}</h2>

            <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                <input
                    type="text"
                    placeholder="Username"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    style={{ padding: '0.5rem', borderRadius: '4px', border: '1px solid #444', background: '#2c2e33', color: 'white' }}
                />
                <input
                    type="password"
                    placeholder="Password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    style={{ padding: '0.5rem', borderRadius: '4px', border: '1px solid #444', background: '#2c2e33', color: 'white' }}
                />

                {error && <div style={{ color: '#ff6b6b', fontSize: '0.8rem' }}>{error}</div>}

                <button type="submit" style={{
                    padding: '0.75rem',
                    borderRadius: '4px',
                    border: 'none',
                    background: '#4dabf7',
                    color: 'white',
                    fontWeight: 'bold',
                    cursor: 'pointer'
                }}>
                    {isLogin ? 'Login' : 'Register'}
                </button>
            </form>

            <div style={{ marginTop: '1rem', textAlign: 'center', fontSize: '0.9rem' }}>
                {isLogin ? "Don't have an account? " : "Already have an account? "}
                <span
                    onClick={() => setIsLogin(!isLogin)}
                    style={{ color: '#4dabf7', cursor: 'pointer', textDecoration: 'underline' }}
                >
                    {isLogin ? 'Register here' : 'Login here'}
                </span>
            </div>
        </div>
    );
};
