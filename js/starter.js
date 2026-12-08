/*
 * Sample pantry for a fresh install. Plain data in the v2 package model, loaded by loadStarter()
 * in logic.js. Names follow the app language; units stay in the app's unit list.
 * No weekly defaults are included.
 */

export function starterIngredients(lang = 'en') {
  const es = lang === 'es';
  const n = (en, esName) => (es ? esName : en);
  return [
    { item: n('Chicken breast', 'Pechuga de pollo'), type: 'Protein', unit: 'breast', q: 1,
      conv: { per: 200, unit: 'g' }, pkgs: [{ label: n('Tray', 'Bandeja'), qty: 500, unit: 'g' }] },
    { item: n('Lean ground turkey', 'Pavo molido magro'), type: 'Protein', unit: 'g', q: 150,
      pkgs: [{ label: n('Pack', 'Paquete'), qty: 454 }] },
    { item: n('Salmon fillet', 'Filete de salmón'), type: 'Protein', unit: 'g', q: 150,
      pkgs: [{ label: n('Pack', 'Paquete'), qty: 400 }] },
    { item: n('Extra-firm tofu', 'Tofu extra firme'), type: 'Protein', unit: 'g', q: 150,
      pkgs: [{ label: n('Box', 'Caja'), qty: 400 }] },
    { item: n('Eggs', 'Huevos'), type: 'Protein', unit: 'unit', q: 2,
      pkgs: [{ label: n('Dozen', 'Docena'), qty: 12, unit: 'unit' }] },
    { item: n('Brown rice', 'Arroz integral'), type: 'Carb', unit: 'g', q: 80,
      pkgs: [{ label: n('Bag', 'Bolsa'), qty: 1, unit: 'kg', preferred: true }] },
    { item: n('Tortillas', 'Tortillas'), type: 'Carb', unit: 'tortilla', q: 2,
      pkgs: [{ label: n('Pack', 'Paquete'), qty: 10, unit: 'tortilla' }] },
    { item: n('Broccoli', 'Brócoli'), type: 'Hot Veggie', unit: 'g', q: 100,
      pkgs: [{ label: n('Bag', 'Bolsa'), qty: 340 }] },
    { item: n('Cucumber', 'Pepino'), type: 'Cold Veggie', unit: 'unit', q: 1 },
    { item: n('Lettuce', 'Lechuga'), type: 'Cold Veggie', unit: 'g', q: 60,
      pkgs: [{ label: n('Head', 'Cabeza'), qty: 300 }] },
    { item: n('Ranch dressing', 'Aderezo ranch'), type: 'Dressing', unit: 'tbsp', q: 1 },
  ];
}
