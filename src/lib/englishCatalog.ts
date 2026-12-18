import base from '../locales/en_us.json';
import ui from '../locales/ui/en_us.json';

// Bundle the fallback UI with the English base so it needs no extra request.
export default { ...base, ...ui };
