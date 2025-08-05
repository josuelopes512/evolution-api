import { configService } from '@config/env.config';
import { eventEmitter } from '@config/event.config';
import { Logger } from '@config/logger.config';
import { PrismaRepository } from '@api/repository/repository.service';

import { CallService } from './call.service';
import { WebRTCService } from './webrtc.service';
import { SignalingServer } from './signaling.service';

const logger = new Logger('REALTIME CALLS MODULE');

// Initialize services for real-time calling
let webrtcService: WebRTCService = null;
let callService: CallService = null;
let signalingServer: SignalingServer = null;

export function initializeRealTimeCallServices(
  prismaRepository: PrismaRepository,
  httpServer?: any
) {
  try {
    logger.info('Initializing real-time call services...');

    // Initialize WebRTC service
    webrtcService = new WebRTCService(configService);
    logger.info('WebRTC Service - Initialized');

    // Initialize Call service
    callService = new CallService(
      configService,
      prismaRepository,
      eventEmitter,
      webrtcService
    );
    logger.info('Call Service - Initialized');

    // Initialize Signaling service if HTTP server is provided
    if (httpServer) {
      signalingServer = new SignalingServer(
        httpServer, 
        configService, 
        eventEmitter, 
        callService
      );
      logger.info('Signaling Server - Initialized');
    } else {
      logger.warn('HTTP Server not provided - Signaling server will be initialized later');
    }

    logger.info('Real-time call services initialized successfully');

    return {
      webrtcService,
      callService,
      signalingServer
    };

  } catch (error) {
    logger.error('Failed to initialize real-time call services: ' + error.message);
    throw error;
  }
}

export function getRealTimeCallServices() {
  return {
    webrtcService,
    callService,
    signalingServer
  };
}

export function isRealTimeCallServicesInitialized() {
  return webrtcService !== null && callService !== null;
}

// Initialize signaling service separately if server becomes available later
export function initializeSignalingServer(httpServer: any) {
  if (!callService) {
    throw new Error('Call service must be initialized before signaling server');
  }

  try {
    signalingServer = new SignalingServer(
      httpServer, 
      configService, 
      eventEmitter, 
      callService
    );
    logger.info('Signaling Server - Initialized (deferred)');
    return signalingServer;
  } catch (error) {
    logger.error('Failed to initialize signaling server: ' + error.message);
    throw error;
  }
}

logger.info('Real-time Calls Module - Loaded');

logger.info('Real-time Calls Module - Loaded');
