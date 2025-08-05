import { JSONSchema7 } from 'json-schema';
import { v4 } from 'uuid';

const numberDefinition = {
  type: 'string',
  description: 'WhatsApp number with or without country code',
  pattern: '^\\+?[1-9]\\d{1,14}$'
};

export const initiateCallSchema: JSONSchema7 = {
  $id: v4(),
  type: 'object',
  properties: {
    number: { ...numberDefinition },
    type: { 
      type: 'string', 
      enum: ['audio', 'video'],
      description: 'Type of call to initiate'
    },
    timeout: { 
      type: 'integer', 
      minimum: 10, 
      maximum: 120,
      default: 30,
      description: 'Call timeout in seconds'
    }
  },
  required: ['number', 'type'],
  additionalProperties: false
};

export const acceptCallSchema: JSONSchema7 = {
  $id: v4(),
  type: 'object',
  properties: {
    callId: {
      type: 'string',
      description: 'Unique identifier of the call'
    },
    sdp: {
      type: 'object',
      properties: {
        type: {
          type: 'string',
          enum: ['answer']
        },
        sdp: {
          type: 'string',
          description: 'SDP answer string'
        }
      },
      required: ['type', 'sdp'],
      additionalProperties: false
    },
    mediaConfig: {
      type: 'object',
      properties: {
        audio: { type: 'boolean', default: true },
        video: { type: 'boolean', default: false }
      },
      additionalProperties: false
    }
  },
  required: ['callId', 'sdp'],
  additionalProperties: false
};

export const declineCallSchema: JSONSchema7 = {
  $id: v4(),
  type: 'object',
  properties: {
    callId: {
      type: 'string',
      description: 'Unique identifier of the call'
    },
    reason: {
      type: 'string',
      enum: ['busy', 'declined', 'timeout', 'network_error'],
      default: 'declined',
      description: 'Reason for declining the call'
    }
  },
  required: ['callId'],
  additionalProperties: false
};

export const endCallSchema: JSONSchema7 = {
  $id: v4(),
  type: 'object',
  properties: {
    callId: {
      type: 'string',
      description: 'Unique identifier of the call'
    },
    reason: {
      type: 'string',
      enum: ['user_ended', 'network_error', 'timeout', 'peer_disconnected'],
      default: 'user_ended',
      description: 'Reason for ending the call'
    }
  },
  required: ['callId'],
  additionalProperties: false
};

export const iceCandidateSchema: JSONSchema7 = {
  $id: v4(),
  type: 'object',
  properties: {
    callId: {
      type: 'string',
      description: 'Unique identifier of the call'
    },
    candidate: {
      type: 'object',
      properties: {
        candidate: { type: 'string' },
        sdpMLineIndex: { type: ['number', 'null'] },
        sdpMid: { type: ['string', 'null'] },
        usernameFragment: { type: ['string', 'null'] }
      },
      required: ['candidate'],
      additionalProperties: false
    },
    fromJid: { ...numberDefinition },
    toJid: { ...numberDefinition }
  },
  required: ['callId', 'candidate', 'fromJid', 'toJid'],
  additionalProperties: false
};

export const callStatusSchema: JSONSchema7 = {
  $id: v4(),
  type: 'object',
  properties: {
    callId: {
      type: 'string',
      description: 'Unique identifier of the call'
    }
  },
  required: ['callId'],
  additionalProperties: false
};

export const callStatisticsSchema: JSONSchema7 = {
  $id: v4(),
  type: 'object',
  properties: {
    callId: {
      type: 'string',
      description: 'Unique identifier of the call'
    },
    statistics: {
      type: 'object',
      properties: {
        packetsLost: { type: 'integer', minimum: 0 },
        bytesReceived: { type: 'integer', minimum: 0 },
        bytesSent: { type: 'integer', minimum: 0 },
        jitter: { type: 'number', minimum: 0 },
        roundTripTime: { type: 'number', minimum: 0 },
        audioLevel: { type: 'number', minimum: 0, maximum: 1 },
        videoResolution: {
          type: 'object',
          properties: {
            width: { type: 'integer', minimum: 1 },
            height: { type: 'integer', minimum: 1 }
          },
          required: ['width', 'height'],
          additionalProperties: false
        }
      },
      required: ['packetsLost', 'bytesReceived', 'bytesSent', 'jitter', 'roundTripTime'],
      additionalProperties: false
    }
  },
  required: ['callId', 'statistics'],
  additionalProperties: false
};
