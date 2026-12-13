import './style.css';
import { startApp } from './ui/app';

const root = document.querySelector<HTMLElement>('#app');
if (root) {
  startApp(root, window).catch((error: unknown) => {
    console.error(error);
    root.textContent = 'RandomWalk failed to start. Please reload the page.';
  });
}
