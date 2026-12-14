import { afterEach, describe, expect, it } from 'vitest';
import { CLASSES, ITEMS, tierName } from './classes';
import { getLang, localize, setLang, subscribeLang, tr, txt } from './i18n';

describe('i18n', () => {
  afterEach(() => setLang('es'));

  it('tr picks the text of the active language', () => {
    setLang('es');
    expect(tr('Hola', 'Hello')).toBe('Hola');
    setLang('en');
    expect(tr('Hola', 'Hello')).toBe('Hello');
    expect(getLang()).toBe('en');
  });

  it('notifies subscribers only when the language actually changes', () => {
    setLang('es');
    let calls = 0;
    const off = subscribeLang(() => calls++);
    setLang('en');
    setLang('en');
    off();
    setLang('es');
    expect(calls).toBe(1);
  });

  it('txt falls back to the Spanish text when there is no translation', () => {
    setLang('en');
    expect(txt('Texto sin traducción')).toBe('Texto sin traducción');
  });

  it('localize turns fields into getters that follow the language', () => {
    const obj = localize({ name: 'Espadachín', hp: 100 }, ['name', 'hp']);
    setLang('es');
    expect(obj.name).toBe('Espadachín');
    setLang('en');
    expect(obj.name).not.toBe('Espadachín');
    expect(obj.hp).toBe(100);
  });

  it('game data reads in English when English is active', () => {
    setLang('en');
    expect(CLASSES[0].ability.name).not.toMatch(/[áéíóúñ]/);
    expect(tierName(1)).not.toBe('');
    const accented = Object.entries(ITEMS)
      .filter(([, item]) => /[áéíóúñ¡¿]/.test(item.name))
      .map(([id]) => id);
    expect(accented).toEqual([]);
  });
});
