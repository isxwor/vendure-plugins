import {
  Body,
  Controller,
  OnApplicationBootstrap,
  Post,
  Res,
} from '@nestjs/common';
import { registerPluginStartupMessage } from '@vendure/core';
import { Response } from 'express';

import { CapjsService } from '../services/capjs.service';

@Controller('cap')
export class CapjsController implements OnApplicationBootstrap {
  constructor(private readonly capjsService: CapjsService) {}

  onApplicationBootstrap() {
    registerPluginStartupMessage('Cap Challenge Endpoint', 'cap/challenge');
    registerPluginStartupMessage('Cap Redeem Endpoint', 'cap/redeem');
  }

  @Post('challenge')
  createChallenge() {
    return this.capjsService.createChallenge();
  }

  @Post('redeem')
  async redeemChallenge(
    @Res() res: Response,
    @Body() body: { token: string; solutions: number[] },
  ) {
    const { token, solutions } = body;

    if (!token || !solutions) {
      return res.status(400).json({ success: false });
    }

    const result = await this.capjsService.redeemChallenge(token, solutions);
    return res.json(result);
  }
}
