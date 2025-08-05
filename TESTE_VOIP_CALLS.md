# 📞 Guia de Teste - Funcionalidade VoIP/Chamadas em Tempo Real

## 🚀 Setup Inicial

### 1. Verificar se a API está rodando
```bash
curl http://localhost:8080
```

### 2. API Key para autenticação
Use a API Key configurada no .env: `429683C4C977415CAAFCCE10F7D57E11`

Adicione o header em todas as requisições:
```
apikey: 429683C4C977415CAAFCCE10F7D57E11
```

## 🔗 Endpoints Disponíveis

Base URL: `http://localhost:8080`

### Rotas de Chamadas (`/call/{instanceName}`)

1. **POST /call/{instanceName}/initiate** - Iniciar uma chamada
2. **POST /call/{instanceName}/accept** - Aceitar uma chamada
3. **POST /call/{instanceName}/decline** - Recusar uma chamada
4. **POST /call/{instanceName}/end** - Finalizar uma chamada
5. **POST /call/{instanceName}/ice-candidate** - Enviar candidatos ICE
6. **GET /call/{instanceName}/status/{callId}** - Status de uma chamada
7. **GET /call/{instanceName}/active** - Listar chamadas ativas

## 🧪 Testes com cURL

### 1. Criar uma Instância (se não existir)
```bash
curl -X POST "http://localhost:8080/instance/create" \
  -H "apikey: 429683C4C977415CAAFCCE10F7D57E11" \
  -H "Content-Type: application/json" \
  -d '{
    "instanceName": "test_instance",
    "qrcode": true
  }'
```

### 2. Iniciar uma Chamada de Áudio
```bash
curl -X POST "http://localhost:8080/call/test_instance/initiate" \
  -H "apikey: 429683C4C977415CAAFCCE10F7D57E11" \
  -H "Content-Type: application/json" \
  -d '{
    "fromJid": "5511999999999@s.whatsapp.net",
    "toJid": "5511888888888@s.whatsapp.net",
    "type": "audio",
    "timeout": 30
  }'
```

### 3. Iniciar uma Chamada de Vídeo
```bash
curl -X POST "http://localhost:8080/call/test_instance/initiate" \
  -H "apikey: 429683C4C977415CAAFCCE10F7D57E11" \
  -H "Content-Type: application/json" \
  -d '{
    "fromJid": "5511999999999@s.whatsapp.net",
    "toJid": "5511888888888@s.whatsapp.net",
    "type": "video",
    "timeout": 45
  }'
```

### 4. Aceitar uma Chamada
```bash
curl -X POST "http://localhost:8080/call/test_instance/accept" \
  -H "apikey: 429683C4C977415CAAFCCE10F7D57E11" \
  -H "Content-Type: application/json" \
  -d '{
    "callId": "UUID_DA_CHAMADA",
    "fromJid": "5511888888888@s.whatsapp.net",
    "mediaConfig": {
      "audio": true,
      "video": false
    }
  }'
```

### 5. Recusar uma Chamada
```bash
curl -X POST "http://localhost:8080/call/test_instance/decline" \
  -H "apikey: 429683C4C977415CAAFCCE10F7D57E11" \
  -H "Content-Type: application/json" \
  -d '{
    "callId": "UUID_DA_CHAMADA",
    "reason": "busy"
  }'
```

### 6. Finalizar uma Chamada
```bash
curl -X POST "http://localhost:8080/call/test_instance/end" \
  -H "apikey: 429683C4C977415CAAFCCE10F7D57E11" \
  -H "Content-Type: application/json" \
  -d '{
    "callId": "UUID_DA_CHAMADA",
    "reason": "user_ended"
  }'
```

### 7. Verificar Status de uma Chamada
```bash
curl -X GET "http://localhost:8080/call/test_instance/status/UUID_DA_CHAMADA" \
  -H "apikey: 429683C4C977415CAAFCCE10F7D57E11"
```

### 8. Listar Chamadas Ativas
```bash
curl -X GET "http://localhost:8080/call/test_instance/active" \
  -H "apikey: 429683C4C977415CAAFCCE10F7D57E11"
```

### 9. Enviar Candidato ICE (WebRTC)
```bash
curl -X POST "http://localhost:8080/call/test_instance/ice-candidate" \
  -H "apikey: 429683C4C977415CAAFCCE10F7D57E11" \
  -H "Content-Type: application/json" \
  -d '{
    "callId": "UUID_DA_CHAMADA",
    "candidate": "candidate:1 1 UDP 2113667326 192.168.1.100 54400 typ host",
    "fromJid": "5511999999999@s.whatsapp.net",
    "toJid": "5511888888888@s.whatsapp.net"
  }'
```

## 🔧 Teste com Postman

### Collection JSON para Postman:
```json
{
  "info": {
    "name": "Evolution API - VoIP Calls",
    "schema": "https://schema.getpostman.com/json/collection/v2.1.0/collection.json"
  },
  "variable": [
    {
      "key": "baseUrl",
      "value": "http://localhost:8080"
    },
    {
      "key": "apikey",
      "value": "429683C4C977415CAAFCCE10F7D57E11"
    },
    {
      "key": "instanceName",
      "value": "test_instance"
    }
  ],
  "item": [
    {
      "name": "Initiate Call",
      "request": {
        "method": "POST",
        "header": [
          {
            "key": "apikey",
            "value": "{{apikey}}"
          },
          {
            "key": "Content-Type",
            "value": "application/json"
          }
        ],
        "url": "{{baseUrl}}/call/{{instanceName}}/initiate",
        "body": {
          "mode": "raw",
          "raw": "{\n  \"fromJid\": \"5511999999999@s.whatsapp.net\",\n  \"toJid\": \"5511888888888@s.whatsapp.net\",\n  \"type\": \"audio\",\n  \"timeout\": 30\n}"
        }
      }
    }
  ]
}
```

## 📱 Testando com Frontend (Exemplo JavaScript)

### HTML básico para teste:
```html
<!DOCTYPE html>
<html>
<head>
    <title>Evolution API Call Test</title>
</head>
<body>
    <h1>Test VoIP Calls</h1>
    <button onclick="initiateCall()">Iniciar Chamada</button>
    <button onclick="getActiveCalls()">Ver Chamadas Ativas</button>
    
    <div id="result"></div>

    <script>
        const API_BASE = 'http://localhost:8080';
        const API_KEY = '429683C4C977415CAAFCCE10F7D57E11';
        const INSTANCE = 'test_instance';

        async function apiCall(endpoint, method = 'GET', body = null) {
            const options = {
                method,
                headers: {
                    'apikey': API_KEY,
                    'Content-Type': 'application/json'
                }
            };
            
            if (body) {
                options.body = JSON.stringify(body);
            }

            try {
                const response = await fetch(`${API_BASE}${endpoint}`, options);
                const data = await response.json();
                document.getElementById('result').innerHTML = 
                    '<pre>' + JSON.stringify(data, null, 2) + '</pre>';
                return data;
            } catch (error) {
                document.getElementById('result').innerHTML = 
                    '<pre>Error: ' + error.message + '</pre>';
            }
        }

        async function initiateCall() {
            await apiCall(`/call/${INSTANCE}/initiate`, 'POST', {
                fromJid: '5511999999999@s.whatsapp.net',
                toJid: '5511888888888@s.whatsapp.net',
                type: 'audio',
                timeout: 30
            });
        }

        async function getActiveCalls() {
            await apiCall(`/call/${INSTANCE}/active`);
        }
    </script>
</body>
</html>
```

## 🔍 Monitoramento e Logs

### 1. Verificar logs da aplicação:
Os logs mostram as atividades das chamadas:
```
[REALTIME CALLS MODULE] WebRTC Service - Initialized
[REALTIME CALLS MODULE] Call Service - Initialized
[REALTIME CALLS MODULE] Signaling Server - Initialized
```

### 2. Verificar status do banco de dados:
```bash
# Verificar se as tabelas de chamadas foram criadas
npx prisma studio --schema=./prisma/postgresql-schema.prisma
```

## ⚠️ Considerações Importantes

1. **Autenticação**: Sempre inclua o header `apikey`
2. **Formato do JID**: Use o formato completo `numero@s.whatsapp.net`
3. **Instância**: Certifique-se de que a instância existe e está conectada
4. **WebRTC**: Os candidatos ICE são gerenciados pelo frontend
5. **Timeout**: As chamadas têm timeout configurável (padrão 30s)

## 🐛 Troubleshooting

### Erro 401 - Unauthorized
- Verifique se o header `apikey` está correto

### Erro 404 - Instance not found
- Crie a instância primeiro ou verifique o nome

### Erro 500 - Internal Server Error
- Verifique os logs da aplicação
- Verifique se o banco de dados está conectado

### Call ID não encontrado
- Verifique se a chamada foi realmente criada
- Use o endpoint `/active` para listar chamadas ativas

## 📊 Estrutura de Resposta

### Resposta de sucesso (Initiate Call):
```json
{
  "callId": "uuid-gerado",
  "offer": null,
  "status": "offer",
  "timestamp": "2025-08-04T21:00:00.000Z"
}
```

### Resposta de erro:
```json
{
  "error": "Mensagem de erro detalhada"
}
```
