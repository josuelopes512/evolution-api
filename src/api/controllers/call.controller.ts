import { Request, Response } from 'express';
import { instanceNameSchema, instanceExistsGuard } from '@validate/validate.schema';
import { 
  initiateCallSchema, 
  acceptCallSchema, 
  declineCallSchema, 
  endCallSchema, 
  iceCandidateSchema,
  callStatusSchema 
} from '@validate/call.schema';
import { RequestHandler, Router } from 'express';
import { HttpStatus } from '@api/routes/index.router';
import { InstanceDto } from '@api/dto/instance.dto';
import { CallService } from '@api/services/call.service';
import { WebRTCService } from '@api/services/webrtc.service';
import { ConfigService } from '@config/env.config';
import { PrismaRepository } from '@api/repository/repository.service';
import EventEmitter2 from 'eventemitter2';
import { Logger } from '@config/logger.config';
import { WAMonitoringService } from '@api/services/monitor.service';
import { OfferCallDto } from '@api/dto/call.dto';

export class CallController {
  private readonly logger = new Logger('CallController');
  private callService: CallService;
  private webrtcService: WebRTCService;

  constructor(
    private readonly waMonitor: WAMonitoringService,
    private configService: ConfigService,
    private repository: PrismaRepository,
    private eventEmitter: EventEmitter2
  ) {
    this.webrtcService = new WebRTCService(configService);
    this.callService = new CallService(
      configService,
      repository,
      eventEmitter,
      this.webrtcService
    );
  }

  // Original method for backward compatibility
  public async offerCall({ instanceName }: InstanceDto, data: OfferCallDto) {
    return await this.waMonitor.waInstances[instanceName].offerCall(data);
  }

  public async initiateCall(request: Request, response: Response) {
    try {
      const instance = request.params as InstanceDto;
      const { number, type, timeout = 30 } = request.body;

      this.logger.info(`Initiating ${type} call to ${number} from instance ${instance.instanceName}`);

      // Get instance data
      const instanceData = await this.repository.instance.findUnique({
        where: { name: instance.instanceName }
      });

      if (!instanceData) {
        return response.status(HttpStatus.NOT_FOUND).json({
          status: HttpStatus.NOT_FOUND,
          message: 'Instance not found'
        });
      }

      // Format JIDs
      const fromJid = instanceData.ownerJid;
      const toJid = number.includes('@') ? number : `${number.replace(/\D/g, '')}@s.whatsapp.net`;

      // Initiate call
      const result = await this.callService.initiateCall(
        instanceData.id,
        fromJid,
        toJid,
        type,
        timeout
      );

      return response.status(HttpStatus.CREATED).json({
        status: HttpStatus.CREATED,
        message: 'Call initiated successfully',
        data: {
          callId: result.callId,
          offer: result.offer,
          fromJid,
          toJid,
          type,
          timeout
        }
      });
    } catch (error) {
      this.logger.error(`Failed to initiate call: ${error.message}`);
      return response.status(HttpStatus.BAD_REQUEST).json({
        status: HttpStatus.BAD_REQUEST,
        message: error.message
      });
    }
  }

  public async acceptCall(request: Request, response: Response) {
    try {
      const instance = request.params as InstanceDto;
      const { callId, sdp, mediaConfig = { audio: true, video: false } } = request.body;

      this.logger.info(`Accepting call ${callId} for instance ${instance.instanceName}`);

      // Get instance data
      const instanceData = await this.repository.instance.findUnique({
        where: { name: instance.instanceName }
      });

      if (!instanceData) {
        return response.status(HttpStatus.NOT_FOUND).json({
          status: HttpStatus.NOT_FOUND,
          message: 'Instance not found'
        });
      }

      const fromJid = instanceData.ownerJid;

      // Accept call
      const result = await this.callService.acceptCall(callId, fromJid, mediaConfig);

      return response.status(HttpStatus.OK).json({
        status: HttpStatus.OK,
        message: 'Call accepted successfully',
        data: {
          callId,
          answer: result.answer,
          mediaConfig
        }
      });
    } catch (error) {
      this.logger.error(`Failed to accept call: ${error.message}`);
      return response.status(HttpStatus.BAD_REQUEST).json({
        status: HttpStatus.BAD_REQUEST,
        message: error.message
      });
    }
  }

  public async declineCall(request: Request, response: Response) {
    try {
      const instance = request.params as InstanceDto;
      const { callId, reason = 'declined' } = request.body;

      this.logger.info(`Declining call ${callId} for instance ${instance.instanceName}`);

      await this.callService.declineCall(callId, reason);

      return response.status(HttpStatus.OK).json({
        status: HttpStatus.OK,
        message: 'Call declined successfully',
        data: {
          callId,
          reason
        }
      });
    } catch (error) {
      this.logger.error(`Failed to decline call: ${error.message}`);
      return response.status(HttpStatus.BAD_REQUEST).json({
        status: HttpStatus.BAD_REQUEST,
        message: error.message
      });
    }
  }

  public async endCall(request: Request, response: Response) {
    try {
      const instance = request.params as InstanceDto;
      const { callId, reason = 'user_ended' } = request.body;

      this.logger.info(`Ending call ${callId} for instance ${instance.instanceName}`);

      await this.callService.endCall(callId, reason);

      return response.status(HttpStatus.OK).json({
        status: HttpStatus.OK,
        message: 'Call ended successfully',
        data: {
          callId,
          reason
        }
      });
    } catch (error) {
      this.logger.error(`Failed to end call: ${error.message}`);
      return response.status(HttpStatus.BAD_REQUEST).json({
        status: HttpStatus.BAD_REQUEST,
        message: error.message
      });
    }
  }

  public async handleIceCandidate(request: Request, response: Response) {
    try {
      const instance = request.params as InstanceDto;
      const { callId, candidate, fromJid, toJid } = request.body;

      this.logger.debug(`Handling ICE candidate for call ${callId}`);

      await this.callService.handleIceCandidate({
        callId,
        candidate,
        fromJid,
        toJid
      });

      return response.status(HttpStatus.OK).json({
        status: HttpStatus.OK,
        message: 'ICE candidate handled successfully'
      });
    } catch (error) {
      this.logger.error(`Failed to handle ICE candidate: ${error.message}`);
      return response.status(HttpStatus.BAD_REQUEST).json({
        status: HttpStatus.BAD_REQUEST,
        message: error.message
      });
    }
  }

  public async getCallStatus(request: Request, response: Response) {
    try {
      const instance = request.params as InstanceDto;
      const { callId } = request.params;

      this.logger.debug(`Getting status for call ${callId}`);

      const call = await this.callService.getCallStatus(callId);

      if (!call) {
        return response.status(HttpStatus.NOT_FOUND).json({
          status: HttpStatus.NOT_FOUND,
          message: 'Call not found'
        });
      }

      return response.status(HttpStatus.OK).json({
        status: HttpStatus.OK,
        message: 'Call status retrieved successfully',
        data: call
      });
    } catch (error) {
      this.logger.error(`Failed to get call status: ${error.message}`);
      return response.status(HttpStatus.BAD_REQUEST).json({
        status: HttpStatus.BAD_REQUEST,
        message: error.message
      });
    }
  }

  public async getCallStatistics(request: Request, response: Response) {
    try {
      const instance = request.params as InstanceDto;
      const { callId } = request.params;

      this.logger.debug(`Getting statistics for call ${callId}`);

      const statistics = await this.callService.getCallStatistics(callId);

      if (!statistics) {
        return response.status(HttpStatus.NOT_FOUND).json({
          status: HttpStatus.NOT_FOUND,
          message: 'Call statistics not found'
        });
      }

      return response.status(HttpStatus.OK).json({
        status: HttpStatus.OK,
        message: 'Call statistics retrieved successfully',
        data: statistics
      });
    } catch (error) {
      this.logger.error(`Failed to get call statistics: ${error.message}`);
      return response.status(HttpStatus.BAD_REQUEST).json({
        status: HttpStatus.BAD_REQUEST,
        message: error.message
      });
    }
  }

  public async getActiveCalls(request: Request, response: Response) {
    try {
      const instance = request.params as InstanceDto;

      this.logger.debug(`Getting active calls for instance ${instance.instanceName}`);

      const activeCalls = await this.callService.getAllActiveCalls();

      return response.status(HttpStatus.OK).json({
        status: HttpStatus.OK,
        message: 'Active calls retrieved successfully',
        data: {
          calls: activeCalls,
          count: activeCalls.length
        }
      });
    } catch (error) {
      this.logger.error(`Failed to get active calls: ${error.message}`);
      return response.status(HttpStatus.BAD_REQUEST).json({
        status: HttpStatus.BAD_REQUEST,
        message: error.message
      });
    }
  }

  // WebSocket event handlers for real-time communication
  public setupWebSocketHandlers(io: any) {
    this.eventEmitter.on('call.offer', (data) => {
      io.to(`instance:${data.instanceId}`).emit('call:offer', data);
    });

    this.eventEmitter.on('call.answer', (data) => {
      io.to(`instance:${data.instanceId}`).emit('call:answer', data);
    });

    this.eventEmitter.on('call.ice-candidate', (data) => {
      io.to(`instance:${data.instanceId}`).emit('call:ice-candidate', data);
    });

    this.eventEmitter.on('call.decline', (data) => {
      io.to(`instance:${data.instanceId}`).emit('call:decline', data);
    });

    this.eventEmitter.on('call.end', (data) => {
      io.to(`instance:${data.instanceId}`).emit('call:end', data);
    });

    this.eventEmitter.on('call.error', (data) => {
      io.to(`instance:${data.instanceId}`).emit('call:error', data);
    });

    this.eventEmitter.on('call.status-update', (data) => {
      io.to(`instance:${data.instanceId}`).emit('call:status-update', data);
    });
  }
}

// Create router function
export function createCallRouter(
  configService: ConfigService,
  repository: PrismaRepository,
  eventEmitter: EventEmitter2,
  waMonitor: WAMonitoringService
): Router {
  const callController = new CallController(waMonitor, configService, repository, eventEmitter);
  const router = Router();

  // Middleware for instance validation
  const validateInstance: RequestHandler = instanceExistsGuard(repository);

  // Routes
  router.post(
    '/call/initiate/:instanceName',
    validateInstance,
    (req, res) => callController.initiateCall(req, res)
  );

  router.post(
    '/call/accept/:instanceName',
    validateInstance,
    (req, res) => callController.acceptCall(req, res)
  );

  router.post(
    '/call/decline/:instanceName',
    validateInstance,
    (req, res) => callController.declineCall(req, res)
  );

  router.post(
    '/call/end/:instanceName',
    validateInstance,
    (req, res) => callController.endCall(req, res)
  );

  router.post(
    '/call/ice-candidate/:instanceName',
    validateInstance,
    (req, res) => callController.handleIceCandidate(req, res)
  );

  router.get(
    '/call/status/:instanceName/:callId',
    validateInstance,
    (req, res) => callController.getCallStatus(req, res)
  );

  router.get(
    '/call/statistics/:instanceName/:callId',
    validateInstance,
    (req, res) => callController.getCallStatistics(req, res)
  );

  router.get(
    '/call/active/:instanceName',
    validateInstance,
    (req, res) => callController.getActiveCalls(req, res)
  );

  return router;
}
