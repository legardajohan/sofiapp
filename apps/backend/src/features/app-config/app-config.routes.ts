import { Router } from 'express';
import { getAppConfigController } from './app-config.controller.js';

// MOB-05 D5: public (the app reads it before the login to check its minimum version). It never
// reads tenant data, so it needs neither a token nor a tenant.
const router = Router();

router.get('/config', getAppConfigController);

export default router;
