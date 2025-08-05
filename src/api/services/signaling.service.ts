import { Server as SocketIOServer, Socket } from 'socket.io';
import { Server as HTTPServer } from 'http';
import EventEmitter2 from 'eventemitter2';
import { Logger } from '@config/logger.config';
import { ConfigService } from '@config/env.config';
import { CallService } from '@api/services/call.service';
import { 
  CallEvent, 
  ICECandidateData, 
  CallOfferData, 
  CallAnswerData,
  CallStatusUpdate
} from '../../@types/call.types';

export class SignalingServer {
  private readonly logger = new Logger('SignalingServer');
  private io: SocketIOServer;
  private connectedClients = new Map<string, Socket>();
  private instanceRooms = new Map<string, Set<string>>();

  constructor(
    private server: HTTPServer,
    private configService: ConfigService,
    private eventEmitter: EventEmitter2,
    private callService: CallService
  ) {
    this.setupSocketServer();
    this.setupEventHandlers();
  }

  private setupSocketServer(): void {
    this.io = new SocketIOServer(this.server, {
      cors: {
        origin: "*",
        methods: ["GET", "POST"]
      },
      transports: ['websocket', 'polling'],
      pingTimeout: 60000,
      pingInterval: 25000
    });

    this.io.on('connection', (socket: Socket) => {
      this.handleConnection(socket);
    });

    this.logger.info('SignalingServer initialized');
  }

  private handleConnection(socket: Socket): void {
    this.logger.info(`Client connected: ${socket.id}`);

    // Handle authentication and instance joining
    socket.on('join-instance', (data: { instanceId: string; token?: string }) => {
      this.handleJoinInstance(socket, data);
    });

    // Call signaling events
    socket.on('call:offer', (data: CallOfferData) => {
      this.handleCallOffer(socket, data);
    });

    socket.on('call:answer', (data: CallAnswerData) => {
      this.handleCallAnswer(socket, data);
    });

    socket.on('call:ice-candidate', (data: ICECandidateData) => {
      this.handleIceCandidate(socket, data);
    });

    socket.on('call:decline', (data: { callId: string; reason?: string }) => {
      this.handleCallDecline(socket, data);
    });

    socket.on('call:end', (data: { callId: string; reason?: string }) => {
      this.handleCallEnd(socket, data);
    });

    // Connection management
    socket.on('disconnect', () => {
      this.handleDisconnection(socket);
    });

    // Error handling
    socket.on('error', (error) => {
      this.logger.error(`Socket error for ${socket.id}: ${error.message}`);
    });
  }

  private handleJoinInstance(socket: Socket, data: { instanceId: string; token?: string }): void {
    try {
      const { instanceId, token } = data;

      // Basic authentication (you might want to add proper JWT validation)
      if (token && !this.validateToken(token)) {
        socket.emit('error', { message: 'Invalid authentication token' });
        return;
      }

      // Join instance room
      const roomName = `instance:${instanceId}`;
      socket.join(roomName);

      // Track client
      this.connectedClients.set(socket.id, socket);
      socket.data.instanceId = instanceId;

      // Track instance rooms
      if (!this.instanceRooms.has(instanceId)) {
        this.instanceRooms.set(instanceId, new Set());
      }
      this.instanceRooms.get(instanceId)?.add(socket.id);

      socket.emit('joined-instance', { instanceId, success: true });
      this.logger.info(`Client ${socket.id} joined instance ${instanceId}`);
    } catch (error) {
      this.logger.error(`Failed to join instance: ${error.message}`);
      socket.emit('error', { message: 'Failed to join instance' });
    }
  }

  private handleCallOffer(socket: Socket, data: CallOfferData): void {
    try {
      this.logger.info(`Call offer from ${socket.id}: ${data.callId}`);

      // Broadcast to target user
      this.broadcastToJid(data.toJid, 'call:incoming-offer', {
        ...data,
        fromSocketId: socket.id
      });

      // Acknowledge to sender
      socket.emit('call:offer-sent', { callId: data.callId, success: true });
    } catch (error) {
      this.logger.error(`Failed to handle call offer: ${error.message}`);
      socket.emit('call:error', { 
        callId: data.callId, 
        message: 'Failed to send call offer' 
      });
    }
  }

  private handleCallAnswer(socket: Socket, data: CallAnswerData): void {
    try {
      this.logger.info(`Call answer from ${socket.id}: ${data.callId}`);

      // Broadcast to caller
      this.broadcastToJid(data.toJid, 'call:answer-received', {
        ...data,
        fromSocketId: socket.id
      });

      // Acknowledge to sender
      socket.emit('call:answer-sent', { callId: data.callId, success: true });
    } catch (error) {
      this.logger.error(`Failed to handle call answer: ${error.message}`);
      socket.emit('call:error', { 
        callId: data.callId, 
        message: 'Failed to send call answer' 
      });
    }
  }

  private handleIceCandidate(socket: Socket, data: ICECandidateData): void {
    try {
      this.logger.debug(`ICE candidate from ${socket.id}: ${data.callId}`);

      // Forward to peer
      this.broadcastToJid(data.toJid, 'call:ice-candidate-received', {
        ...data,
        fromSocketId: socket.id
      });
    } catch (error) {
      this.logger.error(`Failed to handle ICE candidate: ${error.message}`);
    }
  }

  private handleCallDecline(socket: Socket, data: { callId: string; reason?: string }): void {
    try {
      this.logger.info(`Call declined from ${socket.id}: ${data.callId}`);

      // Get call info to find the other participant
      this.callService.getCallStatus(data.callId).then(call => {
        if (call) {
          const targetJid = socket.data.instanceId === call.fromJid ? call.toJid : call.fromJid;
          this.broadcastToJid(targetJid, 'call:declined', data);
        }
      });

      // Decline call in service
      this.callService.declineCall(data.callId, data.reason || 'declined');
    } catch (error) {
      this.logger.error(`Failed to handle call decline: ${error.message}`);
    }
  }

  private handleCallEnd(socket: Socket, data: { callId: string; reason?: string }): void {
    try {
      this.logger.info(`Call ended from ${socket.id}: ${data.callId}`);

      // Get call info to find the other participant
      this.callService.getCallStatus(data.callId).then(call => {
        if (call) {
          const targetJid = socket.data.instanceId === call.fromJid ? call.toJid : call.fromJid;
          this.broadcastToJid(targetJid, 'call:ended', data);
        }
      });

      // End call in service
      this.callService.endCall(data.callId, data.reason || 'user_ended');
    } catch (error) {
      this.logger.error(`Failed to handle call end: ${error.message}`);
    }
  }

  private handleDisconnection(socket: Socket): void {
    this.logger.info(`Client disconnected: ${socket.id}`);

    // Remove from tracking
    this.connectedClients.delete(socket.id);

    // Remove from instance rooms
    if (socket.data.instanceId) {
      const instanceClients = this.instanceRooms.get(socket.data.instanceId);
      if (instanceClients) {
        instanceClients.delete(socket.id);
        if (instanceClients.size === 0) {
          this.instanceRooms.delete(socket.data.instanceId);
        }
      }
    }

    // Handle any active calls this client was involved in
    this.handleClientDisconnectCalls(socket);
  }

  private async handleClientDisconnectCalls(socket: Socket): Promise<void> {
    try {
      // Get all active calls and check if this client was involved
      const activeCalls = await this.callService.getAllActiveCalls();
      
      for (const call of activeCalls) {
        // Check if this socket was part of the call (simplified check)
        if (socket.data.instanceId === call.fromJid || socket.data.instanceId === call.toJid) {
          await this.callService.endCall(call.id, 'peer_disconnected');
        }
      }
    } catch (error) {
      this.logger.error(`Failed to handle disconnect calls: ${error.message}`);
    }
  }

  private broadcastToJid(jid: string, event: string, data: any): void {
    // Find clients connected to this JID (simplified - in reality you'd need proper JID to socket mapping)
    this.io.emit(event, data);
  }

  private broadcastToInstance(instanceId: string, event: string, data: any): void {
    this.io.to(`instance:${instanceId}`).emit(event, data);
  }

  private validateToken(token: string): boolean {
    // Implement proper JWT validation here
    // For now, just check if token exists
    return token && token.length > 0;
  }

  // Setup event handlers from CallService
  private setupEventHandlers(): void {
    this.eventEmitter.on('call.offer', (data: CallOfferData) => {
      this.broadcastToInstance(data.toJid, 'call:offer', data);
    });

    this.eventEmitter.on('call.answer', (data: CallAnswerData) => {
      this.broadcastToInstance(data.toJid, 'call:answer', data);
    });

    this.eventEmitter.on('call.ice-candidate', (data: ICECandidateData) => {
      this.broadcastToInstance(data.toJid, 'call:ice-candidate', data);
    });

    this.eventEmitter.on('call.decline', (data: { callId: string; reason: string }) => {
      this.io.emit('call:decline', data);
    });

    this.eventEmitter.on('call.end', (data: { callId: string; reason: string; duration?: number }) => {
      this.io.emit('call:end', data);
    });

    this.eventEmitter.on('call.error', (data: any) => {
      this.io.emit('call:error', data);
    });

    this.eventEmitter.on('call.status-update', (data: CallStatusUpdate) => {
      this.io.emit('call:status-update', data);
    });
  }

  // Public methods for external use
  public getConnectedClients(): Map<string, Socket> {
    return new Map(this.connectedClients);
  }

  public getInstanceRooms(): Map<string, Set<string>> {
    return new Map(this.instanceRooms);
  }

  public getIO(): SocketIOServer {
    return this.io;
  }

  public broadcastToAll(event: string, data: any): void {
    this.io.emit(event, data);
  }

  public sendToSocket(socketId: string, event: string, data: any): void {
    const socket = this.connectedClients.get(socketId);
    if (socket) {
      socket.emit(event, data);
    }
  }

  // Cleanup method
  public cleanup(): void {
    this.connectedClients.clear();
    this.instanceRooms.clear();
    if (this.io) {
      this.io.close();
    }
    this.logger.info('SignalingServer cleaned up');
  }
}
