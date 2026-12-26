// Runs in a worker of its own, so that a long proof never freezes the page.
import { report } from './proofs.js';

onmessage = ({ data: { module, library, text } }) => {
  const encoder = new TextEncoder();
  const files = new Map(Object.entries(library.text).map(([path, t]) => [path, encoder.encode(t)]));
  for (const [path, base64] of Object.entries(library.binary)) files.set(path, Uint8Array.from(atob(base64), (c) => c.charCodeAt(0)));
  postMessage(report(module, files, text));
};
