import { createPositionSource } from '../src/sensors';

const CASCADE = { lat: 40.191, lon: 44.5153 };
const MAX_LINES = 15;

const modeElement = document.querySelector('#mode');
const logElement = document.querySelector('#log');
const lines: string[] = [];

function log(line: string): void {
  lines.unshift(`${new Date().toLocaleTimeString()}  ${line}`);
  lines.length = Math.min(lines.length, MAX_LINES);
  if (logElement) {
    logElement.textContent = lines.join('\n');
  }
}

const selection = await createPositionSource(window.location.search);
if (modeElement) {
  modeElement.textContent = `Source: ${selection.kind}. Keys: arrows/WASD move 5 m, T teleports to Cascade.`;
}
if (selection.kind === 'simulator') {
  const { attachSimulatorControls, SimulatedCompassSource } =
    await import('../src/sensors/simulator');
  attachSimulatorControls(
    { position: selection.source, compass: new SimulatedCompassSource() },
    { document, getTarget: () => CASCADE },
  );
}
selection.source.start(
  (fix) => {
    log(
      [
        `lat=${fix.lat.toFixed(6)}`,
        `lon=${fix.lon.toFixed(6)}`,
        `acc=${String(Math.round(fix.accuracyM))}m`,
        `heading=${fix.headingDeg === null ? '-' : fix.headingDeg.toFixed(0)}`,
        `speed=${fix.speedMps === null ? '-' : fix.speedMps.toFixed(1)}`,
      ].join('  '),
    );
  },
  (error) => {
    log(`ERROR ${error.kind}: ${error.message}`);
  },
);
