import type { ChipProps } from '@mui/material/Chip';

/** Color válido para `<Chip color={...} />` (evita `as any` por inferencia `string`) */
export type MuiChipColor = NonNullable<ChipProps['color']>;
