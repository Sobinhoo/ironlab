# Editar o robô em equipe

A partir da versão 0.33, a equipe toda pode editar o mesmo robô ao mesmo tempo. Cada mudança aparece para os colegas em menos de um segundo.

## Começar

1. Abra o robô e vá em **Projetos** (clique no nome do robô, no alto da tela).
2. Clique em **Enviar para a equipe** e confirme.
3. Pronto: o robô aparece em **Robôs da equipe** para todos os membros ativos, em qualquer computador ou navegador. Para abrir, clique em **Abrir**.

Robôs que você não enviou continuam só no seu dispositivo, como antes.

## O que aparece na tela

Ao lado do nome do robô:

| Indicador | Significado |
|---|---|
| ☁ **Na equipe** | Tudo enviado. As mudanças dos colegas chegam em tempo real. |
| ⟳ **Enviando** | Suas últimas mudanças estão a caminho do servidor. |
| **Offline · 3** | Sem conexão. Há 3 mudanças guardadas no dispositivo, que serão enviadas quando a internet voltar. Clique para tentar agora. |
| ⚠ **Erro** | O servidor recusou (por exemplo, o robô foi arquivado ou você saiu da equipe). Abra **Projetos** para ver o motivo. |

As bolinhas com iniciais mostram quem mais está com o robô aberto agora.

## Duas pessoas mexendo ao mesmo tempo

O robô é dividido em peças: cada hub, componente, cabo e registro de manutenção.

- **Peças ou campos diferentes:** as mudanças se somam. Se uma pessoa move um motor enquanto outra o renomeia, as duas mudanças ficam.
- **Mesmo campo da mesma peça:** vale a última que chegou ao servidor.
- **Uma pessoa apaga e outra edita a mesma peça:** a exclusão vence.
- **Desfazer** (Ctrl+Z) desfaz só o que você fez. As mudanças dos colegas continuam.

## Sem internet (por exemplo, no Wi-Fi do robô)

Continue trabalhando normalmente. As mudanças ficam no dispositivo, inclusive se você fechar o app. Quando a internet voltar, elas são enviadas por cima do que os colegas fizeram enquanto isso.

## Técnico: arquivar um robô

Em **Projetos → Robôs da equipe**, use o ícone de arquivo. O robô some da lista e ninguém mais consegue editá-lo. Quem estiver com ele aberto recebe um aviso e pode manter uma cópia só no próprio dispositivo. Os dados continuam guardados no servidor enquanto a equipe estiver ativa.

## Limites

- Até 50 robôs ativos por equipe.
- Até 2 MB por robô (bem mais do que um robô FTC completo precisa).
- As **sessões de teste** e a **telemetria ao vivo** continuam só no dispositivo de quem gravou.
