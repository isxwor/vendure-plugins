import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { GqlExecutionContext } from '@nestjs/graphql';
import { UserInputError } from '@vendure/core';

import { CapjsService } from '../services/capjs.service';

@Injectable()
export class CapjsGuard implements CanActivate {
    constructor(private capjsService: CapjsService) {}

    async canActivate(context: ExecutionContext): Promise<boolean> {
        const gqlCtx = GqlExecutionContext.create(context);
        const req = gqlCtx.getContext().req;
        const token = req.headers['x-captcha-token'];
        if (!token) {
            throw new UserInputError('MISSING_CAPTCHA', {
                message: 'Captcha token is required',
            });
        }

        const { success } = await this.capjsService.validateToken(token);
        if (!success) {
            throw new UserInputError('INVALID_CAPTCHA', {
                message: 'Captcha validation failed',
            });
        }
        return true;
    }
}
