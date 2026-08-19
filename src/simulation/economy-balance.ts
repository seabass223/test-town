export const COMMERCIAL_JOBS_PER_BLOCK = 12;
export const INDUSTRIAL_JOBS_PER_BLOCK = 12;
export const RESIDENTS_PER_HOME = 8;
export const residentsFor = (type: string) => type === 'residential-starter' ? 8 : type === 'residential-townhouse' ? 12 : type === 'residential-apartment' ? 20 : 0;
