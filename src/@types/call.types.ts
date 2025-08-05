export interface RealTimeCall {
  id: string;
  instanceId: string;
  fromJid: string;
  toJid: string;
  type: 'audio' | 'video';
  status: 'offer' | 'ringing' | 'accepted' | 'declined' | 'ended' | 'failed';
  startTime?: Date;
  endTime?: Date;
  duration?: number;
  localSdp?: string;
  remoteSdp?: string;
  iceServers?: RTCIceServer[];
  createdAt: Date;
  updatedAt: Date;
}

export interface WebRTCState {
  callId: string;
  status: string;
  iceServers: RTCIceServer[];
  mediaConfig: MediaConfiguration;
  statistics: CallStatistics;
  createdAt: Date;
  lastActivity: Date;
  endedAt?: Date;
}

export interface CallEvent {
  type: 'offer' | 'answer' | 'ice-candidate' | 'end' | 'decline' | 'accept';
  callId: string;
  fromJid: string;
  toJid: string;
  sdp?: RTCSessionDescriptionInit;
  candidate?: RTCIceCandidate;
  timestamp: number;
}

export interface ICECandidateData {
  callId: string;
  candidate: string;
  fromJid: string;
  toJid: string;
}

export interface CallOfferData {
  callId: string;
  fromJid: string;
  toJid: string;
  type: 'audio' | 'video';
  offer: RTCSessionDescriptionInit;
}

export interface CallAnswerData {
  callId: string;
  fromJid: string;
  toJid: string;
  answer: RTCSessionDescriptionInit;
}

export interface CallStatusUpdate {
  callId: string;
  status: RealTimeCall['status'];
  timestamp: number;
  reason?: string;
}

export interface MediaConfiguration {
  audio: boolean;
  video: boolean;
  constraints?: MediaStreamConstraints;
}

export interface CallStatistics {
  packetsLost: number;
  packetsReceived: number;
  bytesSent: number;
  bytesReceived: number;
  audioLevel: number;
  videoResolution?: {
    width: number;
    height: number;
  };
  connectionTime: number;
}

export enum CallErrorType {
  PEER_CONNECTION_FAILED = 'PEER_CONNECTION_FAILED',
  MEDIA_ACCESS_DENIED = 'MEDIA_ACCESS_DENIED',
  SIGNALING_ERROR = 'SIGNALING_ERROR',
  NETWORK_ERROR = 'NETWORK_ERROR',
  TIMEOUT = 'TIMEOUT',
  USER_DECLINED = 'USER_DECLINED',
  UNKNOWN = 'UNKNOWN'
}

export interface CallError {
  type: CallErrorType;
  message: string;
  timestamp: Date;
}
