# Publicar o site de graça

O site roda no **Render** (plano Free) e o banco de dados no **TiDB Cloud Starter** (grátis e compatível com MySQL). Na primeira vez que liga, o app cria as tabelas sozinho.

## 1. Banco de dados: TiDB Cloud

1. Crie uma conta em https://tidbcloud.com (dá para entrar com Google ou GitHub).
2. Crie um cluster do tipo **Starter**, na região **N. Virginia (us-east-1)**.
3. Abra o cluster e clique em **Connect**. Clique em **Generate Password** e guarde a senha, porque ela só aparece uma vez.
4. Monte o endereço do banco com os dados dessa tela:

   ```
   mysql://USUÁRIO:SENHA@HOST:4000/test
   ```

   Por exemplo: `mysql://3xYz123.root:AbCd1234@gateway01.us-east-1.prod.aws.tidbcloud.com:4000/test`

   Se a tela já mostrar um endereço começando com `mysql://`, pode usar ele direto.

## 2. Site: Render

1. Crie uma conta em https://render.com entrando com o GitHub e libere o acesso ao repositório `voyage-planner`.
2. Clique em **New** e depois em **Blueprint**. Escolha o repositório `voyage-planner` e o branch `claude/review-repository-IQR7J`.
3. O Render lê o arquivo `render.yaml` e pede a `DATABASE_URL`: o endereço do banco do passo 1. O `JWT_SECRET` é gerado sozinho.
4. Confirme com **Deploy Blueprint**. Em uns 5 minutos o endereço aparece no topo da página do serviço, algo como `https://voyage-planner.onrender.com`.

Se você criar o serviço sem o Blueprint (**New** → **Web Service**), escolha o mesmo branch e crie à mão, em **Environment**, a `DATABASE_URL` e a `JWT_SECRET` (o botão **Generate** cria um valor).

## Contas

Cada pessoa cria a própria conta com e-mail e senha na tela inicial. Para planejar junto, abra a viagem, clique em **Compartilhar** e adicione o e-mail da pessoa. Quem ainda não tem conta vê a viagem assim que se cadastrar com esse e-mail.

A primeira conta criada fica com as viagens feitas antes, quando o site usava uma senha única (`ADMIN_PASSWORD`). Essa variável não é mais usada e pode ser apagada do Render.

## Mapa

Quando tiver a chave do Google Maps: no serviço, abra **Environment**, adicione `VITE_GOOGLE_MAPS_API_KEY` e salve com **Save, rebuild, and deploy**.

## Bom saber

- No plano grátis o site dorme depois de 15 minutos sem visitas, e a visita seguinte espera cerca de 1 minuto. Para evitar isso, um serviço grátis como o cron-job.org pode abrir o site a cada 10 minutos; um único site acordado o mês todo cabe nas 750 horas grátis do Render.
- Cada commit novo nesse branch é publicado sozinho.
- Se algo der errado, a aba **Logs** do serviço no Render mostra o motivo.
- Outro banco MySQL que exija TLS também serve: adicione a variável `DATABASE_SSL=true`.
