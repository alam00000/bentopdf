import { describe, it, expect } from 'vitest';
import { categories } from '../js/config/tools';

interface ToolItem {
  id?: string;
  href?: string;
  link?: string;
  name: string;
  icon: string;
  subtitle?: string;
}

interface ToolCategory {
  name: string;
  tools: ToolItem[];
}

describe('Tool Categories Configuration', () => {
  it('should be an array of category objects', () => {
    expect(Array.isArray(categories)).toBe(true);
    expect(categories.length).toBeGreaterThan(0);
  });

  (categories as ToolCategory[]).forEach((category) => {
    describe(`Category: "${category.name}"`, () => {
      it('should have a non-empty "name" string and a non-empty "tools" array', () => {
        expect(typeof category.name).toBe('string');
        expect(category.name.trim().length).toBeGreaterThan(0);
        expect(Array.isArray(category.tools)).toBe(true);
        expect(category.tools.length).toBeGreaterThan(0);
      });

      it('should not contain any duplicate tool IDs within its own list', () => {
        const toolIdentifiers = category.tools.map(
          (tool) => tool.id ?? tool.href ?? tool.link
        );
        const uniqueToolIdentifiers = new Set(toolIdentifiers);
    // **KEY CHANGE**: This test now ensures IDs are unique only WITHIN this specific category.
    it('should not contain any duplicate tool IDs within its own list', () => {
      const toolIds = category.tools.map((tool) => {
        if ('id' in tool) return tool.id;
        if ('href' in tool) {
          const match = (tool as { href: string }).href.match(
            /\/([^/]+)\.html$/
          );
          return match ? match[1] : (tool as { href: string }).href;
        }
        return 'unknown';
      });
      const uniqueToolIds = new Set(toolIds);

        expect(
          toolIdentifiers.every((val) => typeof val === 'string' && val.trim().length > 0)
        ).toBe(true);
        expect(uniqueToolIdentifiers.size).toBe(toolIdentifiers.length);
      });

      category.tools.forEach((tool) => {
        describe(`Tool: "${tool.name}"`, () => {
          it('should have the correct properties with non-empty string values', () => {
            const identifier = tool.id ?? tool.href ?? tool.link;
            expect(typeof identifier).toBe('string');
            expect(identifier!.trim().length).toBeGreaterThan(0);

            expect(tool).toHaveProperty('name');
            expect(typeof tool.name).toBe('string');
            expect(tool.name.trim().length).toBeGreaterThan(0);

            expect(tool).toHaveProperty('icon');
            expect(typeof tool.icon).toBe('string');
            expect(tool.icon.trim().length).toBeGreaterThan(0);

            if ('subtitle' in tool && tool.subtitle !== undefined) {
              expect(typeof tool.subtitle).toBe('string');
              expect(tool.subtitle.trim().length).toBeGreaterThan(0);
            }
          });
        });
      });
    });
  });
});
