insert into planos values ('gratis', 'Grátis', 60), ('escola', 'Escola', null);

create table turmas (
  id uuid primary key default gen_random_uuid(),
  escola_id uuid not null references escolas on delete cascade,
  nome text not null,
  curso text not null,
  turno text not null check (turno in ('matutino', 'vespertino', 'noturno', 'integral')),
  ano int not null check (ano between 2000 and 2100),
  vagas int not null check (vagas between 1 and 200),
  unique (escola_id, id),
  unique (escola_id, nome, curso, ano)
);

create table alunos (
  id uuid primary key default gen_random_uuid(),
  escola_id uuid not null references escolas on delete cascade,
  numero text not null,
  nome text not null,
  nascimento date not null,
  responsavel text not null,
  contato text not null,
  criado_em timestamptz not null default now(),
  unique (escola_id, id),
  unique (escola_id, numero)
);
create index alunos_nome on alunos (escola_id, lower(nome));

create table matriculas (
  id uuid primary key default gen_random_uuid(),
  escola_id uuid not null,
  aluno_id uuid not null,
  turma_id uuid not null,
  situacao text not null default 'ativa' check (situacao in ('ativa', 'transferida', 'cancelada')),
  inicio date not null default hoje(),
  fim date,
  foreign key (escola_id, aluno_id) references alunos (escola_id, id) on delete cascade,
  foreign key (escola_id, turma_id) references turmas (escola_id, id),
  check ((situacao = 'ativa') = (fim is null))
);
-- O banco garante: cada aluno tem no máximo uma matrícula ativa.
create unique index matricula_ativa on matriculas (aluno_id) where situacao = 'ativa';
create index matriculas_turma on matriculas (turma_id) where situacao = 'ativa';

create table pedidos (
  id uuid primary key default gen_random_uuid(),
  escola_id uuid not null,
  aluno_id uuid not null,
  protocolo text not null unique,
  tipo text not null check (tipo in ('declaracao', 'historico', 'boletim', 'transferencia')),
  situacao text not null default 'aberto' check (situacao in ('aberto', 'preparo', 'pronto', 'entregue')),
  criado_em timestamptz not null default now(),
  foreign key (escola_id, aluno_id) references alunos (escola_id, id) on delete cascade
);
create index pedidos_fila on pedidos (escola_id, criado_em) where situacao <> 'entregue';
create index pedidos_aluno on pedidos (aluno_id);

-- Histórico: quem mudou e quando.
create table pedido_eventos (
  pedido_id uuid not null references pedidos on delete cascade,
  situacao text not null,
  usuario_id uuid not null references usuarios,
  em timestamptz not null default now(),
  primary key (pedido_id, situacao)
);
