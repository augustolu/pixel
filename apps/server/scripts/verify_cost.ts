
import { io } from 'socket.io-client';

const SOCKET_URL = 'http://localhost:3001';

const socket = io(SOCKET_URL, {
    transports: ['websocket']
});

socket.on('connect', () => {
    console.log('Connected to server');
    socket.emit('join_world');
});

let initialBalance = 0;

socket.on('balance_update', (balance) => {
    console.log('Balance update:', balance);
    if (initialBalance === 0) {
        initialBalance = balance;
        console.log('Initial Balance:', initialBalance);

        // Place a pixel far away to ensure it's empty
        const x = Math.floor(Math.random() * 10000) + 10000;
        const y = Math.floor(Math.random() * 10000) + 10000;

        console.log(`Placing pixel at ${x}, ${y}`);
        socket.emit('place_pixel', { x, y, color: '#FF0000' });
    } else {
        const cost = initialBalance - balance;
        console.log('Cost deducted:', cost);
        if (cost === 1) {
            console.log('SUCCESS: Cost is 1');
        } else {
            console.error(`FAILURE: Cost is ${cost}`);
        }
        socket.disconnect();
        process.exit(0);
    }
});

socket.on('error_message', (msg) => {
    console.error('Error:', msg);
    socket.disconnect();
    process.exit(1);
});
