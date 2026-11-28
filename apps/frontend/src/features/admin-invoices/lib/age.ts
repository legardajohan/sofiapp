/** `ageHours` from the backend → «hace 5 horas», «hace 3 días». */
export function formatAge(ageHours: number): string {
  if (ageHours < 1) return 'hace menos de 1 hora';
  if (ageHours < 24) return ageHours === 1 ? 'hace 1 hora' : `hace ${ageHours} horas`;
  const days = Math.floor(ageHours / 24);
  return days === 1 ? 'hace 1 día' : `hace ${days} días`;
}
