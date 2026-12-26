import { creerApplication } from './application.js';
import { lireConfiguration } from './configuration.js';

const configuration = lireConfiguration();
const app = await creerApplication(configuration);
await app.listen(configuration.port);
