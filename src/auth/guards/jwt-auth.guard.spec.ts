import { JwtAuthGuard } from './jwt-auth.guard.js';
describe('JwtAuthGuard', () => { it('is a reusable Passport JWT guard', () => { expect(new JwtAuthGuard()).toBeInstanceOf(JwtAuthGuard); expect(Object.getPrototypeOf(JwtAuthGuard.prototype)).not.toBe(Object.prototype); }); });
