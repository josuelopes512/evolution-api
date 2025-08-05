import { ConnectionState, WAConnectionState, WASocket } from 'baileys';
import { io, Socket } from 'socket.io-client';
import EventEmitter2 from 'eventemitter2';
import { Logger } from '@config/logger.config';
import { ConfigService } from '@config/env.config';
import { CallService } from '../../../services/call.service';
import { WebRTCService } from '../../../services/webrtc.service';
import { SignalingServer } from '../../../services/signaling.service';

import { ClientToServerEvents, ServerToClientEvents } from './transport.type';

let baileys_connection_state: WAConnectionState = 'close';

// Enhanced VoIP integration with real-time call support
export const useVoiceCallsBaileys = async (
  wavoip_token: string,
  baileys_sock: WASocket,
  status?: WAConnectionState,
  logger?: boolean,
  // New parameters for real-time calls
  eventEmitter?: EventEmitter2,
  configService?: ConfigService,
  callService?: CallService,
  webrtcService?: WebRTCService
) => {
  baileys_connection_state = status ?? 'close';

  const log = new Logger('VoiceCallsBaileys');

  // Original wavoip.com connection
  const socket: Socket<ServerToClientEvents, ClientToServerEvents> = io('https://devices.wavoip.com/baileys', {
    transports: ['websocket'],
    path: `/${wavoip_token}/websocket`,
  });

  // Setup original wavoip handlers
  setupWavoipHandlers(socket, baileys_sock, logger);

  // Setup enhanced real-time call handlers if services are provided
  if (eventEmitter && configService && callService && webrtcService) {
    setupRealTimeCallHandlers(
      socket, 
      baileys_sock, 
      eventEmitter, 
      configService, 
      callService, 
      webrtcService, 
      log
    );
  }

  // Setup Baileys event handlers
  setupBaileysEventHandlers(socket, baileys_sock, logger);

  return socket;
};

function setupWavoipHandlers(
  socket: Socket<ServerToClientEvents, ClientToServerEvents>,
  baileys_sock: WASocket,
  logger?: boolean
): void {
  socket.on('connect', () => {
    if (logger) console.log('[*] - Wavoip connected', socket.id);

    socket.emit(
      'init',
      baileys_sock.authState.creds.me,
      baileys_sock.authState.creds.account,
      baileys_connection_state,
    );
  });

  socket.on('disconnect', () => {
    if (logger) console.log('[*] - Wavoip disconnect');
  });

  socket.on('connect_error', (error) => {
    if (socket.active) {
      if (logger)
        console.log(
          '[*] - Wavoip connection error temporary failure, the socket will automatically try to reconnect',
          error,
        );
    } else {
      if (logger) console.log('[*] - Wavoip connection error', error.message);
    }
  });

  socket.on('onWhatsApp', async (jid, callback) => {
    try {
      const response: any = await baileys_sock.onWhatsApp(jid);
      callback(response);
      if (logger) console.log('[*] Success on call onWhatsApp function', response, jid);
    } catch (error) {
      if (logger) console.error('[*] Error on call onWhatsApp function', error);
    }
  });

  socket.on('profilePictureUrl', async (jid, type, timeoutMs, callback) => {
    try {
      const response = await baileys_sock.profilePictureUrl(jid, type, timeoutMs);
      callback(response);
      if (logger) console.log('[*] Success on call profilePictureUrl function', response);
    } catch (error) {
      if (logger) console.error('[*] Error on call profilePictureUrl function', error);
    }
  });

  socket.on('assertSessions', async (jids, force, callback) => {
    try {
      const response = await baileys_sock.assertSessions(jids, force);
      callback(response);
      if (logger) console.log('[*] Success on call assertSessions function', response);
    } catch (error) {
      if (logger) console.error('[*] Error on call assertSessions function', error);
    }
  });

  socket.on('createParticipantNodes', async (jids, message, extraAttrs, callback) => {
    try {
      const response = await baileys_sock.createParticipantNodes(jids, message, extraAttrs);
      callback(response, true);
      if (logger) console.log('[*] Success on call createParticipantNodes function', response);
    } catch (error) {
      if (logger) console.error('[*] Error on call createParticipantNodes function', error);
    }
  });

  socket.on('getUSyncDevices', async (jids, useCache, ignoreZeroDevices, callback) => {
    try {
      const response = await baileys_sock.getUSyncDevices(jids, useCache, ignoreZeroDevices);
      callback(response);
      if (logger) console.log('[*] Success on call getUSyncDevices function', response);
    } catch (error) {
      if (logger) console.error('[*] Error on call getUSyncDevices function', error);
    }
  });

  socket.on('generateMessageTag', async (callback) => {
    try {
      const response = await baileys_sock.generateMessageTag();
      callback(response);
      if (logger) console.log('[*] Success on call generateMessageTag function', response);
    } catch (error) {
      if (logger) console.error('[*] Error on call generateMessageTag function', error);
    }
  });

  socket.on('sendNode', async (stanza, callback) => {
    try {
      console.log('sendNode', JSON.stringify(stanza));
      const response = await baileys_sock.sendNode(stanza);
      callback(true);
      if (logger) console.log('[*] Success on call sendNode function', response);
    } catch (error) {
      if (logger) console.error('[*] Error on call sendNode function', error);
    }
  });

  socket.on('signalRepository:decryptMessage', async (jid, type, ciphertext, callback) => {
    try {
      const response = await baileys_sock.signalRepository.decryptMessage({
        jid: jid,
        type: type,
        ciphertext: ciphertext,
      });
      callback(response);
      if (logger) console.log('[*] Success on call signalRepository:decryptMessage function', response);
    } catch (error) {
      if (logger) console.error('[*] Error on call signalRepository:decryptMessage function', error);
    }
  });
}

function setupRealTimeCallHandlers(
  socket: Socket<ServerToClientEvents, ClientToServerEvents>,
  baileys_sock: WASocket,
  eventEmitter: EventEmitter2,
  configService: ConfigService,
  callService: CallService,
  webrtcService: WebRTCService,
  log: Logger
): void {
  // Enhanced call offer handling
  socket.on('rtc:call-offer', async (data: {
    callId: string;
    fromJid: string;
    toJid: string;
    type: 'audio' | 'video';
    sdp: RTCSessionDescriptionInit;
  }) => {
    try {
      log.info(`Received real-time call offer: ${data.callId}`);
      
      // Create WebRTC peer connection
      await webrtcService.createPeerConnection(data.callId, false);
      
      // Set remote description
      await webrtcService.setRemoteDescription(data.callId, data.sdp);
      
      // Emit to application layer
      eventEmitter.emit('call.offer.received', {
        callId: data.callId,
        fromJid: data.fromJid,
        toJid: data.toJid,
        type: data.type,
        timestamp: Date.now()
      });
      
      log.info(`Call offer processed: ${data.callId}`);
    } catch (error) {
      log.error(`Failed to process call offer: ${error.message}`);
      socket.emit('rtc:call-error', {
        callId: data.callId,
        error: error.message,
        type: 'offer_failed'
      });
    }
  });

  // Enhanced call answer handling
  socket.on('rtc:call-answer', async (data: {
    callId: string;
    fromJid: string;
    toJid: string;
    sdp: RTCSessionDescriptionInit;
  }) => {
    try {
      log.info(`Received real-time call answer: ${data.callId}`);
      
      // Set remote description
      await webrtcService.setRemoteDescription(data.callId, data.sdp);
      
      // Emit to application layer
      eventEmitter.emit('call.answer.received', {
        callId: data.callId,
        fromJid: data.fromJid,
        toJid: data.toJid,
        timestamp: Date.now()
      });
      
      log.info(`Call answer processed: ${data.callId}`);
    } catch (error) {
      log.error(`Failed to process call answer: ${error.message}`);
      socket.emit('rtc:call-error', {
        callId: data.callId,
        error: error.message,
        type: 'answer_failed'
      });
    }
  });

  // ICE candidate handling
  socket.on('rtc:ice-candidate', async (data: {
    callId: string;
    candidate: RTCIceCandidate;
    fromJid: string;
    toJid: string;
  }) => {
    try {
      log.debug(`Received ICE candidate for call: ${data.callId}`);
      
      await webrtcService.addIceCandidate(data.callId, data.candidate);
      
      log.debug(`ICE candidate processed: ${data.callId}`);
    } catch (error) {
      log.error(`Failed to process ICE candidate: ${error.message}`);
    }
  });

  // Call termination handling
  socket.on('rtc:call-end', async (data: {
    callId: string;
    reason?: string;
  }) => {
    try {
      log.info(`Received call end: ${data.callId} - reason: ${data.reason}`);
      
      await callService.endCall(data.callId, data.reason || 'peer_ended');
      
      log.info(`Call ended: ${data.callId}`);
    } catch (error) {
      log.error(`Failed to end call: ${error.message}`);
    }
  });

  // Call statistics request
  socket.on('rtc:get-stats', async (data: { callId: string }, callback) => {
    try {
      const stats = await callService.getCallStatistics(data.callId);
      callback({ success: true, statistics: stats });
    } catch (error) {
      callback({ success: false, error: error.message });
    }
  });

  // Media control
  socket.on('rtc:toggle-media', async (data: {
    callId: string;
    type: 'audio' | 'video';
    enabled: boolean;
  }) => {
    try {
      log.info(`Toggle media for call ${data.callId}: ${data.type} = ${data.enabled}`);
      
      const webrtcState = webrtcService.getActiveCall(data.callId);
      if (webrtcState?.localStream) {
        const tracks = data.type === 'audio' 
          ? webrtcState.localStream.getAudioTracks()
          : webrtcState.localStream.getVideoTracks();
        
        tracks.forEach(track => {
          track.enabled = data.enabled;
        });
        
        // Notify peer about media state change
        socket.emit('rtc:media-state-changed', {
          callId: data.callId,
          type: data.type,
          enabled: data.enabled
        });
      }
    } catch (error) {
      log.error(`Failed to toggle media: ${error.message}`);
    }
  });

  // Setup event emitters for outgoing events
  eventEmitter.on('call.offer.send', (data) => {
    socket.emit('rtc:call-offer', data);
  });

  eventEmitter.on('call.answer.send', (data) => {
    socket.emit('rtc:call-answer', data);
  });

  eventEmitter.on('call.ice-candidate.send', (data) => {
    socket.emit('rtc:ice-candidate', data);
  });

  eventEmitter.on('call.end.send', (data) => {
    socket.emit('rtc:call-end', data);
  });
}

function setupBaileysEventHandlers(
  socket: Socket<ServerToClientEvents, ClientToServerEvents>,
  baileys_sock: WASocket,
  logger?: boolean
): void {
  // Connection state updates
  baileys_sock.ev.on('connection.update', (update: Partial<ConnectionState>) => {
    const { connection } = update;

    if (connection) {
      baileys_connection_state = connection;
      socket
        .timeout(1000)
        .emit(
          'connection.update:status',
          baileys_sock.authState.creds.me,
          baileys_sock.authState.creds.account,
          connection,
        );
    }

    if (update.qr) {
      socket.timeout(1000).emit('connection.update:qr', update.qr);
    }
  });

  // Original call event handlers
  baileys_sock.ws.on('CB:call', (packet) => {
    if (logger) console.log('[*] Signaling received');
    socket.volatile.timeout(1000).emit('CB:call', packet);
    
    // Also emit enhanced call event for real-time processing
    try {
      const callData = parseCallPacket(packet);
      if (callData) {
        socket.emit('rtc:call-packet', callData);
      }
    } catch (error) {
      if (logger) console.error('[*] Error parsing call packet:', error);
    }
  });

  baileys_sock.ws.on('CB:ack,class:call', (packet) => {
    if (logger) console.log('[*] Signaling ack received');
    socket.volatile.timeout(1000).emit('CB:ack,class:call', packet);
  });
}

// Helper function to parse call packets for enhanced processing
function parseCallPacket(packet: any): any | null {
  try {
    // Parse WhatsApp call packet structure
    // This would need to be implemented based on the actual packet structure
    if (packet && packet.attrs && packet.attrs.type === 'offer') {
      return {
        type: 'offer',
        callId: packet.attrs.id,
        from: packet.attrs.from,
        to: packet.attrs.to,
        mediaType: packet.attrs['media-type'] || 'audio',
        timestamp: Date.now()
      };
    }
    return null;
  } catch (error) {
    console.error('Error parsing call packet:', error);
    return null;
  }
}

// Enhanced call management functions
export const createRealTimeCall = async (
  socket: Socket,
  fromJid: string,
  toJid: string,
  type: 'audio' | 'video',
  webrtcService: WebRTCService
): Promise<{ callId: string; offer: RTCSessionDescriptionInit }> => {
  const callId = `${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  
  // Create peer connection
  await webrtcService.createPeerConnection(callId, true);
  
  // Create offer
  const offer = await webrtcService.createOffer(callId, {
    audio: true,
    video: type === 'video'
  });
  
  // Send offer via socket
  socket.emit('rtc:call-offer', {
    callId,
    fromJid,
    toJid,
    type,
    sdp: offer
  });
  
  return { callId, offer };
};

export const acceptRealTimeCall = async (
  socket: Socket,
  callId: string,
  fromJid: string,
  toJid: string,
  offer: RTCSessionDescriptionInit,
  webrtcService: WebRTCService
): Promise<RTCSessionDescriptionInit> => {
  // Create peer connection
  await webrtcService.createPeerConnection(callId, false);
  
  // Create answer
  const answer = await webrtcService.createAnswer(callId, offer, {
    audio: true,
    video: offer.sdp?.includes('video') || false
  });
  
  // Send answer via socket
  socket.emit('rtc:call-answer', {
    callId,
    fromJid,
    toJid,
    sdp: answer
  });
  
  return answer;
};

export const endRealTimeCall = async (
  socket: Socket,
  callId: string,
  reason?: string
): Promise<void> => {
  socket.emit('rtc:call-end', {
    callId,
    reason: reason || 'user_ended'
  });
};
