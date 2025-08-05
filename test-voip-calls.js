#!/usr/bin/env node

/**
 * Script de Teste Automatizado para VoIP Calls - Evolution API
 * Execute: node test-voip-calls.js
 */

const axios = require('axios');

// Configurações
const API_BASE = 'http://localhost:8080';
const API_KEY = '429683C4C977415CAAFCCE10F7D57E11';
const INSTANCE_NAME = 'test_voip';

// Headers padrão
const headers = {
  'apikey': API_KEY,
  'Content-Type': 'application/json'
};

// Função para fazer requisições à API
async function apiRequest(endpoint, method = 'GET', data = null) {
  try {
    const config = {
      method,
      url: `${API_BASE}${endpoint}`,
      headers,
      data
    };

    const response = await axios(config);
    return { success: true, data: response.data, status: response.status };
  } catch (error) {
    return { 
      success: false, 
      error: error.response?.data || error.message,
      status: error.response?.status
    };
  }
}

// Função para aguardar um tempo
const sleep = (ms) => new Promise(resolve => setTimeout(resolve, ms));

// Testes
async function runTests() {
  console.log('🚀 Iniciando testes da funcionalidade VoIP...\n');

  // 1. Verificar se a API está rodando
  console.log('1. ✅ Verificando se a API está rodando...');
  const healthCheck = await apiRequest('/');
  if (!healthCheck.success) {
    console.log('❌ API não está respondendo!');
    console.log('Error:', healthCheck.error);
    return;
  }
  console.log('✅ API está rodando\n');

  // 2. Criar instância de teste (se não existir)
  console.log('2. 📱 Criando instância de teste...');
  const createInstance = await apiRequest('/instance/create', 'POST', {
    instanceName: INSTANCE_NAME,
    qrcode: true
  });
  
  if (createInstance.success) {
    console.log('✅ Instância criada com sucesso');
  } else if (createInstance.status === 409) {
    console.log('ℹ️ Instância já existe');
  } else {
    console.log('⚠️ Erro ao criar instância:', createInstance.error);
  }
  console.log('');

  // 3. Listar chamadas ativas (deve estar vazio)
  console.log('3. 📋 Listando chamadas ativas...');
  const activeCalls = await apiRequest(`/call/${INSTANCE_NAME}/active`);
  if (activeCalls.success) {
    console.log('✅ Chamadas ativas:', activeCalls.data);
  } else {
    console.log('❌ Erro ao listar chamadas:', activeCalls.error);
  }
  console.log('');

  // 4. Iniciar uma chamada de áudio
  console.log('4. 📞 Iniciando chamada de áudio...');
  const initiateCall = await apiRequest(`/call/${INSTANCE_NAME}/initiate`, 'POST', {
    fromJid: '5511999999999@s.whatsapp.net',
    toJid: '5511888888888@s.whatsapp.net',
    type: 'audio',
    timeout: 30
  });

  let callId = null;
  if (initiateCall.success) {
    callId = initiateCall.data.callId;
    console.log('✅ Chamada iniciada com sucesso!');
    console.log('📱 Call ID:', callId);
  } else {
    console.log('❌ Erro ao iniciar chamada:', initiateCall.error);
    return;
  }
  console.log('');

  // 5. Verificar status da chamada
  console.log('5. 🔍 Verificando status da chamada...');
  await sleep(1000); // Aguarda 1 segundo
  const callStatus = await apiRequest(`/call/${INSTANCE_NAME}/status/${callId}`);
  if (callStatus.success) {
    console.log('✅ Status da chamada:', callStatus.data);
  } else {
    console.log('❌ Erro ao verificar status:', callStatus.error);
  }
  console.log('');

  // 6. Aceitar a chamada
  console.log('6. ✅ Aceitando a chamada...');
  const acceptCall = await apiRequest(`/call/${INSTANCE_NAME}/accept`, 'POST', {
    callId: callId,
    fromJid: '5511888888888@s.whatsapp.net',
    mediaConfig: {
      audio: true,
      video: false
    }
  });

  if (acceptCall.success) {
    console.log('✅ Chamada aceita com sucesso!');
  } else {
    console.log('❌ Erro ao aceitar chamada:', acceptCall.error);
  }
  console.log('');

  // 7. Aguardar um pouco e verificar status novamente
  console.log('7. ⏳ Aguardando 2 segundos...');
  await sleep(2000);
  
  const callStatus2 = await apiRequest(`/call/${INSTANCE_NAME}/status/${callId}`);
  if (callStatus2.success) {
    console.log('✅ Status atualizado:', callStatus2.data);
  } else {
    console.log('❌ Erro ao verificar status:', callStatus2.error);
  }
  console.log('');

  // 8. Enviar candidato ICE (simulado)
  console.log('8. 🌐 Enviando candidato ICE...');
  const iceCandidate = await apiRequest(`/call/${INSTANCE_NAME}/ice-candidate`, 'POST', {
    callId: callId,
    candidate: 'candidate:1 1 UDP 2113667326 192.168.1.100 54400 typ host',
    fromJid: '5511999999999@s.whatsapp.net',
    toJid: '5511888888888@s.whatsapp.net'
  });

  if (iceCandidate.success) {
    console.log('✅ Candidato ICE enviado com sucesso!');
  } else {
    console.log('❌ Erro ao enviar candidato ICE:', iceCandidate.error);
  }
  console.log('');

  // 9. Finalizar a chamada
  console.log('9. 🔚 Finalizando a chamada...');
  const endCall = await apiRequest(`/call/${INSTANCE_NAME}/end`, 'POST', {
    callId: callId,
    reason: 'test_completed'
  });

  if (endCall.success) {
    console.log('✅ Chamada finalizada com sucesso!');
  } else {
    console.log('❌ Erro ao finalizar chamada:', endCall.error);
  }
  console.log('');

  // 10. Verificar se a lista de chamadas ativas está vazia
  console.log('10. 📋 Verificando chamadas ativas após finalização...');
  const finalActiveCalls = await apiRequest(`/call/${INSTANCE_NAME}/active`);
  if (finalActiveCalls.success) {
    console.log('✅ Chamadas ativas finais:', finalActiveCalls.data);
  } else {
    console.log('❌ Erro ao listar chamadas finais:', finalActiveCalls.error);
  }

  console.log('\n🎉 Testes concluídos!');
}

// Teste de chamada de vídeo
async function testVideoCall() {
  console.log('\n📹 Testando chamada de vídeo...\n');

  const initiateVideoCall = await apiRequest(`/call/${INSTANCE_NAME}/initiate`, 'POST', {
    fromJid: '5511999999999@s.whatsapp.net',
    toJid: '5511777777777@s.whatsapp.net',
    type: 'video',
    timeout: 45
  });

  if (initiateVideoCall.success) {
    const callId = initiateVideoCall.data.callId;
    console.log('✅ Chamada de vídeo iniciada!');
    console.log('📱 Call ID:', callId);

    // Aguardar um pouco e recusar a chamada
    await sleep(2000);
    
    const declineCall = await apiRequest(`/call/${INSTANCE_NAME}/decline`, 'POST', {
      callId: callId,
      reason: 'user_busy'
    });

    if (declineCall.success) {
      console.log('✅ Chamada de vídeo recusada com sucesso!');
    } else {
      console.log('❌ Erro ao recusar chamada:', declineCall.error);
    }
  } else {
    console.log('❌ Erro ao iniciar chamada de vídeo:', initiateVideoCall.error);
  }
}

// Executar testes
async function main() {
  try {
    await runTests();
    await testVideoCall();
  } catch (error) {
    console.log('❌ Erro geral:', error.message);
  }
}

// Verificar se o axios está disponível
try {
  require.resolve('axios');
  main();
} catch (error) {
  console.log('❌ Axios não está instalado!');
  console.log('Execute: npm install axios');
  console.log('Ou use cURL com os comandos do arquivo TESTE_VOIP_CALLS.md');
}
