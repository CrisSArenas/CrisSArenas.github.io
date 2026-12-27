/* Runs every fleet size away from the page, so that the picture stays smooth meanwhile. */
import { measured } from './measure.ts';

onmessage = (e: MessageEvent<number[]>) => { for (const n of e.data) postMessage([n, measured(n)]); };
