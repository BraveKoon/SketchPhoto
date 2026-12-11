// jpeg-js (used for the scan filters) needs a global Buffer, which React Native does not provide.
import { Buffer } from 'buffer';
import { registerRootComponent } from 'expo';
import App from './App';

if (typeof globalThis.Buffer === 'undefined') globalThis.Buffer = Buffer;
registerRootComponent(App);
