// Hero image embedded as base64 (split into part files) so the repo stays text-only.
import { PART1 } from './part1';
import { PART2 } from './part2';
import { PART3 } from './part3';
import { PART4 } from './part4';
import { PART5 } from './part5';
import { PART6 } from './part6';
import { PART7 } from './part7';
import { PART8 } from './part8';

const PARTS = [PART1, PART2, PART3, PART4, PART5, PART6, PART7, PART8];


export function GET() {
  return new Response(Buffer.from(PARTS.join(''), 'base64'), {
    headers: { 'Content-Type': 'image/jpeg', 'Cache-Control': 'public, max-age=31536000, immutable' },
  });
}
