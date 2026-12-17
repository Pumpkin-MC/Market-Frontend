import base from '../locales/en.json';
import ui from '../locales/ui/en.json';

// Bundle the fallback UI with the English base so it needs no extra request.
export default { ...base, ...ui };
