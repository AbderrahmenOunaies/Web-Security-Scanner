import { UsersController } from './users.controller.js';
describe('UsersController', () => {
  it('delegates profile and password operations', async () => {
    const s = { findById: vi.fn(), update: vi.fn(), updatePassword: vi.fn() };
    const c = new UsersController(s as any);
    const r = { user: { id: 'u' } } as any;
    await c.me(r);
    await c.update(r, { name: 'B' } as any);
    await c.updatePassword(r, {
      currentPassword: 'oldpass',
      newPassword: 'newpass',
    } as any);
    expect(s.findById).toHaveBeenCalledWith('u');
    expect(s.update).toHaveBeenCalledWith('u', { name: 'B' });
    expect(s.updatePassword).toHaveBeenCalledWith('u', {
      currentPassword: 'oldpass',
      newPassword: 'newpass',
    });
  });
});
