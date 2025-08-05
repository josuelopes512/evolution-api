import { RouterBroker } from '@api/abstract/abstract.router';
import { OfferCallDto } from '@api/dto/call.dto';
import { callController } from '@api/server.module';
import { offerCallSchema } from '@validate/validate.schema';
import { RequestHandler, Router } from 'express';

import { HttpStatus } from './index.router';

export class CallRouter extends RouterBroker {
  constructor(...guards: RequestHandler[]) {
    super();
    
    // Original call offer endpoint
    this.router.post(this.routerPath('offer'), ...guards, async (req, res) => {
      const response = await this.dataValidate<OfferCallDto>({
        request: req,
        schema: offerCallSchema,
        ClassRef: OfferCallDto,
        execute: (instance, data) => callController.offerCall(instance, data),
      });

      return res.status(HttpStatus.CREATED).json(response);
    });

    // Real-time call endpoints - simplified without validation for now
    this.router.post(this.routerPath('initiate'), ...guards, async (req, res) => {
      try {
        return await callController.initiateCall(req, res);
      } catch (error) {
        return res.status(HttpStatus.BAD_REQUEST).json({ error: error.message });
      }
    });

    this.router.post(this.routerPath('accept'), ...guards, async (req, res) => {
      try {
        return await callController.acceptCall(req, res);
      } catch (error) {
        return res.status(HttpStatus.BAD_REQUEST).json({ error: error.message });
      }
    });

    this.router.post(this.routerPath('decline'), ...guards, async (req, res) => {
      try {
        return await callController.declineCall(req, res);
      } catch (error) {
        return res.status(HttpStatus.BAD_REQUEST).json({ error: error.message });
      }
    });

    this.router.post(this.routerPath('end'), ...guards, async (req, res) => {
      try {
        return await callController.endCall(req, res);
      } catch (error) {
        return res.status(HttpStatus.BAD_REQUEST).json({ error: error.message });
      }
    });

    this.router.post(this.routerPath('ice-candidate'), ...guards, async (req, res) => {
      try {
        return await callController.handleIceCandidate(req, res);
      } catch (error) {
        return res.status(HttpStatus.BAD_REQUEST).json({ error: error.message });
      }
    });

    this.router.get(this.routerPath('status/:callId'), ...guards, async (req, res) => {
      try {
        return await callController.getCallStatus(req, res);
      } catch (error) {
        return res.status(HttpStatus.BAD_REQUEST).json({ error: error.message });
      }
    });

    this.router.get(this.routerPath('active'), ...guards, async (req, res) => {
      try {
        return await callController.getActiveCalls(req, res);
      } catch (error) {
        return res.status(HttpStatus.BAD_REQUEST).json({ error: error.message });
      }
    });
  }

  public readonly router: Router = Router();
}
