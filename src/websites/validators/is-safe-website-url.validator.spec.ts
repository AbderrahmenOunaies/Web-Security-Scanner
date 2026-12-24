import { validate } from 'class-validator';
import { CreateWebsiteDto } from '../dto/create-website.dto.js';
describe('website URL validation', () => {
  async function errors(url: string) {
    const dto = Object.assign(new CreateWebsiteDto(), { name: 'Site', url });
    return validate(dto);
  }
  it('accepts HTTP and HTTPS', async () => {
    expect(await errors('http://example.com')).toHaveLength(0);
    expect(await errors('https://example.com/path')).toHaveLength(0);
  });
  it('rejects unsupported protocols, malformed URLs, and credentials', async () => {
    expect((await errors('ftp://example.com')).length).toBeGreaterThan(0);
    expect((await errors('not-a-url')).length).toBeGreaterThan(0);
    expect(
      (await errors('https://user:pass@example.com')).length,
    ).toBeGreaterThan(0);
  });
});
