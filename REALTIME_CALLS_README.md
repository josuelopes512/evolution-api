# Real-Time Voice and Video Calls with Evolution API

## 📋 Overview

Esta implementação adiciona suporte completo para chamadas de voz e vídeo em tempo real usando WebRTC no Evolution API com WhatsApp Baileys. O sistema combina a funcionalidade existente do wavoip.com com uma nova arquitetura WebRTC nativa.

## 🏗️ Architecture

### Components

1. **CallService** - Gerenciamento de chamadas e lógica de negócio
2. **WebRTCService** - Conexões peer-to-peer WebRTC
3. **SignalingServer** - Servidor de sinalização WebSocket
4. **CallController** - Endpoints REST para chamadas
5. **Enhanced VoiceCallsBaileys** - Integração aprimorada com Baileys

### Flow Diagram

```
Cliente A          Evolution API         Cliente B
   |                     |                    |
   |-- POST /call/initiate -->               |
   |                     |-- WebSocket -->   |
   |                     |   call:offer      |
   |                     |                   |
   |<-- WebSocket call:answer <------------- |
   |                     |                   |
   |<-- ICE Candidates -->|<-- ICE Candidates |
   |                     |                   |
   |<------ WebRTC P2P Connection --------> |
```

## 🚀 Getting Started

### 1. Installation

As dependências já estão incluídas no projeto:
- `socket.io` - WebSocket para sinalização
- `eventemitter2` - Event management
- `uuid` - ID generation

### 2. Environment Variables

Adicione as seguintes variáveis ao seu `.env`:

```env
# WebRTC Configuration
WEBRTC_ENABLED=true
WEBRTC_STUN_SERVERS=stun:stun.l.google.com:19302
WEBRTC_TURN_SERVERS=turn:your-turn-server.com:3478
WEBRTC_TURN_USERNAME=username
WEBRTC_TURN_PASSWORD=password

# Call Settings
CALL_MAX_DURATION=3600  # 1 hour
CALL_TIMEOUT=30         # 30 seconds for accepting
CALL_CLEANUP_INTERVAL=300 # 5 minutes cleanup
```

### 3. Database Schema (Optional)

Se `DATABASE.SAVE_DATA.CALLS` estiver habilitado, adicione ao schema Prisma:

```prisma
model Call {
  id          String    @id @default(cuid())
  instanceId  String
  fromJid     String
  toJid       String
  type        CallType  @default(AUDIO)
  status      CallStatus @default(OFFER)
  startTime   DateTime?
  endTime     DateTime?
  duration    Int?      // seconds
  localSdp    String?
  remoteSdp   String?
  createdAt   DateTime  @default(now())
  updatedAt   DateTime  @updatedAt
  
  instance    Instance  @relation(fields: [instanceId], references: [id])
  
  @@map("calls")
}

enum CallType {
  AUDIO
  VIDEO
}

enum CallStatus {
  OFFER
  RINGING
  ACCEPTED
  DECLINED
  ENDED
  FAILED
}
```

## 📡 API Endpoints

### Initiate Call
```http
POST /call/initiate/:instanceName
Content-Type: application/json

{
  "number": "+5511999999999",
  "type": "video",
  "timeout": 30
}
```

**Response:**
```json
{
  "status": 201,
  "message": "Call initiated successfully",
  "data": {
    "callId": "550e8400-e29b-41d4-a716-446655440000",
    "offer": {
      "type": "offer",
      "sdp": "v=0\r\no=- ..."
    },
    "fromJid": "5511999999999@s.whatsapp.net",
    "toJid": "5511888888888@s.whatsapp.net",
    "type": "video",
    "timeout": 30
  }
}
```

### Accept Call
```http
POST /call/accept/:instanceName
Content-Type: application/json

{
  "callId": "550e8400-e29b-41d4-a716-446655440000",
  "sdp": {
    "type": "answer",
    "sdp": "v=0\r\no=- ..."
  },
  "mediaConfig": {
    "audio": true,
    "video": true
  }
}
```

### Decline Call
```http
POST /call/decline/:instanceName
Content-Type: application/json

{
  "callId": "550e8400-e29b-41d4-a716-446655440000",
  "reason": "busy"
}
```

### End Call
```http
POST /call/end/:instanceName
Content-Type: application/json

{
  "callId": "550e8400-e29b-41d4-a716-446655440000",
  "reason": "user_ended"
}
```

### Handle ICE Candidate
```http
POST /call/ice-candidate/:instanceName
Content-Type: application/json

{
  "callId": "550e8400-e29b-41d4-a716-446655440000",
  "candidate": {
    "candidate": "candidate:1 1 UDP 2130706431 192.168.1.100 54400 typ host",
    "sdpMLineIndex": 0,
    "sdpMid": "0"
  },
  "fromJid": "5511999999999@s.whatsapp.net",
  "toJid": "5511888888888@s.whatsapp.net"
}
```

### Get Call Status
```http
GET /call/status/:instanceName/:callId
```

### Get Call Statistics
```http
GET /call/statistics/:instanceName/:callId
```

### Get Active Calls
```http
GET /call/active/:instanceName
```

## 🔌 WebSocket Events

### Client → Server

#### Join Instance Room
```javascript
socket.emit('join-instance', {
  instanceId: 'your-instance-id',
  token: 'optional-auth-token'
});
```

#### Call Offer
```javascript
socket.emit('call:offer', {
  callId: 'unique-call-id',
  fromJid: 'caller@s.whatsapp.net',
  toJid: 'callee@s.whatsapp.net',
  type: 'video',
  sdp: { type: 'offer', sdp: '...' }
});
```

#### Call Answer
```javascript
socket.emit('call:answer', {
  callId: 'unique-call-id',
  fromJid: 'callee@s.whatsapp.net',
  toJid: 'caller@s.whatsapp.net',
  sdp: { type: 'answer', sdp: '...' }
});
```

#### ICE Candidate
```javascript
socket.emit('call:ice-candidate', {
  callId: 'unique-call-id',
  candidate: { /* RTCIceCandidate */ },
  fromJid: 'sender@s.whatsapp.net',
  toJid: 'receiver@s.whatsapp.net'
});
```

### Server → Client

#### Incoming Call Offer
```javascript
socket.on('call:incoming-offer', (data) => {
  console.log('Incoming call from:', data.fromJid);
  // Show incoming call UI
});
```

#### Call Answer Received
```javascript
socket.on('call:answer-received', (data) => {
  console.log('Call answered:', data.callId);
  // Handle call acceptance
});
```

#### ICE Candidate Received
```javascript
socket.on('call:ice-candidate-received', (data) => {
  // Add ICE candidate to peer connection
  peerConnection.addIceCandidate(data.candidate);
});
```

#### Call Events
```javascript
socket.on('call:declined', (data) => {
  console.log('Call declined:', data.reason);
});

socket.on('call:ended', (data) => {
  console.log('Call ended:', data.reason);
});

socket.on('call:error', (data) => {
  console.error('Call error:', data.message);
});
```

## 💻 Frontend Integration

### Basic HTML5 Example

```html
<!DOCTYPE html>
<html>
<head>
    <title>Evolution API Real-Time Calls</title>
</head>
<body>
    <video id="localVideo" autoplay muted></video>
    <video id="remoteVideo" autoplay></video>
    
    <button onclick="initiateCall()">Start Call</button>
    <button onclick="endCall()">End Call</button>

    <script src="/socket.io/socket.io.js"></script>
    <script>
        const socket = io();
        let peerConnection;
        let localStream;
        let currentCallId;

        // WebRTC configuration
        const config = {
            iceServers: [
                { urls: 'stun:stun.l.google.com:19302' }
            ]
        };

        // Initialize
        socket.emit('join-instance', {
            instanceId: 'your-instance-id'
        });

        // Handle incoming call offer
        socket.on('call:incoming-offer', async (data) => {
            if (confirm(`Incoming ${data.type} call from ${data.fromJid}. Accept?`)) {
                await acceptCall(data);
            } else {
                declineCall(data.callId);
            }
        });

        // Handle call answer
        socket.on('call:answer-received', async (data) => {
            await peerConnection.setRemoteDescription(data.sdp);
        });

        // Handle ICE candidates
        socket.on('call:ice-candidate-received', async (data) => {
            await peerConnection.addIceCandidate(data.candidate);
        });

        async function initiateCall() {
            try {
                // Get user media
                localStream = await navigator.mediaDevices.getUserMedia({
                    video: true,
                    audio: true
                });
                
                document.getElementById('localVideo').srcObject = localStream;

                // Create peer connection
                peerConnection = new RTCPeerConnection(config);
                
                // Add local stream
                localStream.getTracks().forEach(track => {
                    peerConnection.addTrack(track, localStream);
                });

                // Handle remote stream
                peerConnection.ontrack = (event) => {
                    document.getElementById('remoteVideo').srcObject = event.streams[0];
                };

                // Handle ICE candidates
                peerConnection.onicecandidate = (event) => {
                    if (event.candidate) {
                        socket.emit('call:ice-candidate', {
                            callId: currentCallId,
                            candidate: event.candidate,
                            fromJid: 'your-jid@s.whatsapp.net',
                            toJid: 'target-jid@s.whatsapp.net'
                        });
                    }
                };

                // Create offer
                const offer = await peerConnection.createOffer();
                await peerConnection.setLocalDescription(offer);

                // Send via REST API
                const response = await fetch('/call/initiate/your-instance', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        number: '+5511999999999',
                        type: 'video',
                        timeout: 30
                    })
                });

                const result = await response.json();
                currentCallId = result.data.callId;
                
            } catch (error) {
                console.error('Error initiating call:', error);
            }
        }

        async function acceptCall(data) {
            try {
                currentCallId = data.callId;
                
                // Get user media
                localStream = await navigator.mediaDevices.getUserMedia({
                    video: data.type === 'video',
                    audio: true
                });
                
                document.getElementById('localVideo').srcObject = localStream;

                // Create peer connection
                peerConnection = new RTCPeerConnection(config);
                
                // Add local stream
                localStream.getTracks().forEach(track => {
                    peerConnection.addTrack(track, localStream);
                });

                // Handle remote stream
                peerConnection.ontrack = (event) => {
                    document.getElementById('remoteVideo').srcObject = event.streams[0];
                };

                // Handle ICE candidates
                peerConnection.onicecandidate = (event) => {
                    if (event.candidate) {
                        socket.emit('call:ice-candidate', {
                            callId: currentCallId,
                            candidate: event.candidate,
                            fromJid: data.toJid,
                            toJid: data.fromJid
                        });
                    }
                };

                // Set remote description and create answer
                await peerConnection.setRemoteDescription(data.sdp);
                const answer = await peerConnection.createAnswer();
                await peerConnection.setLocalDescription(answer);

                // Send answer via REST API
                await fetch('/call/accept/your-instance', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        callId: currentCallId,
                        sdp: answer,
                        mediaConfig: {
                            audio: true,
                            video: data.type === 'video'
                        }
                    })
                });
                
            } catch (error) {
                console.error('Error accepting call:', error);
            }
        }

        function declineCall(callId) {
            fetch('/call/decline/your-instance', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    callId: callId,
                    reason: 'declined'
                })
            });
        }

        function endCall() {
            if (currentCallId) {
                fetch('/call/end/your-instance', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        callId: currentCallId,
                        reason: 'user_ended'
                    })
                });
                
                // Clean up local resources
                if (localStream) {
                    localStream.getTracks().forEach(track => track.stop());
                }
                if (peerConnection) {
                    peerConnection.close();
                }
                
                document.getElementById('localVideo').srcObject = null;
                document.getElementById('remoteVideo').srcObject = null;
                currentCallId = null;
            }
        }
    </script>
</body>
</html>
```

## 🔧 Advanced Configuration

### Custom STUN/TURN Servers

```javascript
const customConfig = {
    iceServers: [
        { urls: 'stun:your-stun-server.com:3478' },
        {
            urls: 'turn:your-turn-server.com:3478',
            username: 'your-username',
            credential: 'your-password'
        }
    ],
    iceCandidatePoolSize: 10
};
```

### Media Constraints

```javascript
const mediaConstraints = {
    audio: {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true
    },
    video: {
        width: { ideal: 1280 },
        height: { ideal: 720 },
        frameRate: { ideal: 30 }
    }
};
```

### Call Quality Monitoring

```javascript
async function getCallStatistics(callId) {
    const response = await fetch(`/call/statistics/your-instance/${callId}`);
    const stats = await response.json();
    
    console.log('Call Statistics:', {
        packetsLost: stats.data.packetsLost,
        jitter: stats.data.jitter,
        roundTripTime: stats.data.roundTripTime
    });
}

// Monitor call quality every 5 seconds
setInterval(() => {
    if (currentCallId) {
        getCallStatistics(currentCallId);
    }
}, 5000);
```

## 🐛 Troubleshooting

### Common Issues

1. **WebRTC Connection Failed**
   - Check STUN/TURN server configuration
   - Verify firewall settings
   - Ensure HTTPS for production

2. **Media Access Denied**
   - Check browser permissions
   - Ensure HTTPS for media access
   - Verify microphone/camera availability

3. **Call Not Connecting**
   - Check WebSocket connection
   - Verify instance authentication
   - Check network connectivity

### Debug Mode

Enable debug logging:

```env
LOG_LEVEL=debug
WEBRTC_DEBUG=true
```

### Performance Optimization

- Use dedicated TURN servers for production
- Implement call recording if needed
- Monitor bandwidth usage
- Set appropriate video resolution limits

## 📚 Additional Resources

- [WebRTC Documentation](https://webrtc.org/)
- [Socket.IO Documentation](https://socket.io/docs/)
- [Baileys Documentation](https://github.com/WhiskeySockets/Baileys)
- [Evolution API Documentation](https://doc.evolution-api.com/)

## 🤝 Contributing

Para contribuir com melhorias na funcionalidade de chamadas:

1. Fork o repositório
2. Crie uma branch para sua feature
3. Implemente as mudanças
4. Adicione testes
5. Submeta um Pull Request

## 📄 License

This implementation is part of Evolution API and follows the same Apache 2.0 license.
