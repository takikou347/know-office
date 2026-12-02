# ワークスペースのイメージ。know-office の全体を置き場にして作る (社員が考えるの 3.2)
# Node 22.23.5。版は digest で固定する
# 依存はリポジトリの packageManager と同じ pnpm で別の段に入れ、できた node_modules だけを写す。その pnpm は最後のイメージに残さない
# 最後のイメージの pnpm は、社員の通信が registry に届かないので、リポジトリの packageManager の版を落としに行かない包みから呼ぶ
FROM node:22-bookworm-slim@sha256:e9f565d32859f0cbfb52125eafe8be39390f24dac302dc3cdf566e8ba3ab21ee AS deps
RUN npm install -g pnpm@10.34.9
WORKDIR /opt/workspace
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY packages/core/package.json packages/core/
COPY apps/workspace/package.json apps/workspace/
COPY apps/office/package.json apps/office/
RUN pnpm install --frozen-lockfile --prod --ignore-scripts --filter @know-office/workspace...

FROM node:22-bookworm-slim@sha256:e9f565d32859f0cbfb52125eafe8be39390f24dac302dc3cdf566e8ba3ab21ee

# 社員は root でない staff (uid 10001) で動く。Debian の staff の組は /usr/local に書ける事があるので、組は別の office にする
# エディタの補完の tsc は、社員ともサーバーとも違う lsp (uid 10002) で動く (src/lsp-tsc.ts)。社員の作業 (/work とホーム) と両方のプロセスに触れない
# サーバーは root で動き、SDK の子のプロセスだけを staff に落とす (src/spawn.ts)。社員はサーバーの環境、メモリ、8080 番に触れない
# 固定した digest の後に出た Debian の弱点の直し (zlib、zstd、pam など) を、作る時に入れる
RUN apt-get update \
  && apt-get upgrade -y --no-install-recommends \
  && apt-get install -y --no-install-recommends git ripgrep ca-certificates \
  && rm -rf /var/lib/apt/lists/* \
  && npm install -g pnpm@12.25.1 \
  && rm -rf /usr/local/lib/node_modules/npm /usr/local/lib/node_modules/corepack /usr/local/bin/npm /usr/local/bin/npx /usr/local/bin/corepack /root/.npm \
  && rm /usr/local/bin/pnpm \
  && printf '#!/bin/sh\nexport npm_config_manage_package_manager_versions=false\nexec /usr/local/lib/node_modules/pnpm/pnpm "$@"\n' > /usr/local/bin/pnpm \
  && chmod 0755 /usr/local/bin/pnpm \
  && groupadd --gid 10001 office \
  && useradd --create-home --shell /bin/bash --uid 10001 --gid office staff \
  && chmod 0700 /home/staff \
  && groupadd --gid 10002 lsp \
  && useradd --no-create-home --home-dir /nonexistent --shell /usr/sbin/nologin --uid 10002 --gid lsp lsp

# ワークスペースのコードとフックは /opt/workspace に置き、root の持ち物で社員が書けなくする
WORKDIR /opt/workspace
COPY --from=deps /opt/workspace ./
COPY packages/core/src packages/core/src
COPY apps/workspace/src apps/workspace/src
RUN chown -R root:root /opt/workspace && chmod -R go-w /opt/workspace

# 社員が書けるのはタスクのリポジトリを置く /work だけ。lsp の tsc が読めないよう 0700 にする
# レビューの木はサーバーが root で /review に広げ、lsp は読むだけ。社員は書けない
RUN mkdir /work && chown staff:office /work && chmod 0700 /work \
  && mkdir /review && chmod 0755 /review

# USER を置かず root で起こす。uid を落とすには root が要る。サーバーの置き場は社員が書けない所にし、/work は SDK の子のプロセスにだけ渡す
WORKDIR /opt/workspace
# Containers が外向きの HTTPS を受け手に回すための CA を信じる
ENV NODE_EXTRA_CA_CERTS=/etc/cloudflare/certs/cloudflare-containers-ca.crt
EXPOSE 8080
CMD ["node", "--experimental-strip-types", "--disable-warning=ExperimentalWarning", "/opt/workspace/apps/workspace/src/main.ts"]
