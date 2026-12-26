const material = (name, E, nu, Fy, Fu, rho, alpha) => ({
  name,
  E: E * 1e3,
  nu,
  Fy,
  Fu,
  rho: rho * 1e-12,
  alpha: alpha * 1e-6,
});

export const MATERIALS = [
  material('IS 2062 E250', 200, 0.3, 250, 410, 7850, 12),
  material('IS 2062 E350', 200, 0.3, 350, 490, 7850, 12),
  material('ASTM A36', 200, 0.3, 250, 400, 7850, 12),
  material('ASTM A572 Gr 50', 200, 0.3, 345, 450, 7850, 12),
  material('ASTM A992', 200, 0.3, 345, 450, 7850, 12),
  material('S275', 210, 0.3, 275, 410, 7850, 12),
  material('S355', 210, 0.3, 355, 470, 7850, 12),
  material('SS400', 205, 0.3, 245, 400, 7850, 12),
  material('SA-516 Gr 70', 200, 0.3, 260, 485, 7850, 12),
  material('SA-106 Gr B', 200, 0.3, 240, 415, 7850, 12),
  material('SA-240 304L', 195, 0.3, 170, 485, 8000, 16.5),
  material('SA-240 316', 195, 0.3, 205, 515, 8000, 16),
  material('Aluminium 6061-T6', 68.9, 0.33, 240, 260, 2700, 23.6),
  material('Titanium Gr 2', 103, 0.34, 275, 345, 4510, 8.6),
  material('Copper (annealed)', 117, 0.33, 70, 220, 8940, 17),
  material('Timber C24', 11, 0.35, 24, 24, 420, 5),
];
