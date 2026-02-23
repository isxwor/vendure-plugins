import { applyDecorators, UseGuards } from '@nestjs/common';

import { CapjsGuard } from '../guards/capjs.guard';

export function CapjsValidate() {
  return applyDecorators(UseGuards(CapjsGuard));
}
