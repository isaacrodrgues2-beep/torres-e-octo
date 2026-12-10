const produtos = {
  "pomada-matte": "Pomada Matte",
  "shampoo-puring": "Shampoo Puring",
  "leave-in": "Leave-in",
  "balm-barba": "Balm para Barba",
  "pomada-po": "Pomada em Pó",
  "shampoo-barba": "Shampoo para Barba",
  "sculpt-mist": "Texturizador Sculpt Mist"
};

export async function onRequestPost(context) {
  try {
    const token = context.env.MERCADO_PAGO_TEST_ACCESS_TOKEN;

    if (!token) {
      return Response.json(
        { erro: "Ambiente de teste ainda não configurado." },
        { status: 503 }
      );
    }

    const { items, email, recebimento, totalCentavos } =
      await context.request.json();

    if (
      recebimento !== "retirada" ||
      !Array.isArray(items) ||
      !items.length ||
      typeof email !== "string" ||
      !email.includes("@") ||
      items.some(item =>
        !Object.hasOwn(produtos, item.id) ||
        !Number.isInteger(item.qty) ||
        item.qty < 1 ||
        item.qty > 99
      )
    ) {
      return Response.json(
        { erro: "Pedido inválido." },
        { status: 400 }
      );
    }

    const quantidade = items.reduce(
      (total, item) => total + item.qty, 0
    );

    if (quantidade > 99) {
      return Response.json(
        { erro: "Quantidade acima do limite." },
        { status: 400 }
      );
    }

    const desconto = quantidade === 1 ? 5 : 7;
    const preco = Math.round(
      8990 * (100 - desconto) / 100
    );

    if (totalCentavos !== undefined && totalCentavos !== preco * quantidade) {
      return Response.json(
        { erro: "O valor da sacola mudou. Confirme o preço com a equipe." },
        { status: 409 }
      );
    }

    const referencia = crypto.randomUUID();

    const resposta = await fetch(
      "https://api.mercadopago.com/v1/orders",
      {
        method: "POST",
        headers: {
          "Authorization": `Bearer ${token}`,
          "Content-Type": "application/json",
          "X-Idempotency-Key": referencia
        },
        body: JSON.stringify({
          type: "online",
          processing_mode: "manual",
          external_reference: referencia,
          total_amount: (
            preco * quantidade / 100
          ).toFixed(2),
          payer: { email },
          items: items.map(item => ({
            external_code: item.id,
            title: produtos[item.id],
            quantity: item.qty,
            unit_price: (preco / 100).toFixed(2)
          })),
          config: {
            payment_method: {
              max_installments:
                quantidade === 1 ? 2 :
                quantidade === 2 ? 3 : 5
            }
          }
        })
      }
    );

    const pedido = await resposta.json();

    if (!resposta.ok || !pedido.checkout_url) {
      return Response.json(
        { erro: "Não foi possível criar o pagamento." },
        { status: 502 }
      );
    }

    return Response.json({
      checkout_url: pedido.checkout_url,
      pedido: pedido.id,
      referencia
    });

  } catch {
    return Response.json(
      { erro: "Erro ao processar pedido." },
      { status: 400 }
    );
  }
}
