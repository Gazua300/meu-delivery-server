import { randomUUID } from 'crypto'
import bcrypt from 'bcryptjs'
import ConnectToDatabase from '../data/Connexion'

/**
 * Seed de demonstração do Meu Delivery.
 *
 * Cria clientes e pedidos fictícios para todos os provedores cadastrados
 * que tenham produtos, distribuídos pelos últimos 6 meses. Os pedidos
 * finalizados já nascem com pagamento aprovado registrado localmente,
 * sem chamar o Mercado Pago: eles representam um histórico passado.
 *
 * Rodar de novo substitui apenas os dados criados por este seed
 * (clientes com e-mail @meudelivery.demo). Pedidos reais não são tocados.
 */

const DEMO_EMAIL_DOMAIN = '@meudelivery.demo'
const FINISHED_PER_MONTH = [5, 6, 7, 6, 9, 15]

const CLIENT_NAMES = [
    'Ana Beatriz Lima',
    'Bruno Carvalho',
    'Camila Duarte',
    'Diego Ferreira',
    'Elisa Monteiro',
    'Felipe Andrade',
    'Gabriela Santos',
    'Henrique Rocha',
    'Isabela Freitas',
    'João Pedro Alves',
    'Karina Mendes',
    'Lucas Oliveira',
    'Mariana Costa',
    'Nicolas Ribeiro',
    'Patrícia Gomes',
    'Rafael Teixeira',
    'Sofia Barbosa',
    'Thiago Moreira'
]

type Provider = {
    id: string
    name: string
}

type Product = {
    id: string
    name: string
    description: string
    price: string | number
    photoUrl: string | null
    provider: string
}

type DemoClient = {
    id: string
    username: string
    email: string
    address: string
}

// Gerador determinístico: a mesma demonstração a cada rodada.
const createRandom = (seed: number) => {
    let state = seed >>> 0
    return () => {
        state = (state + 0x6d2b79f5) >>> 0
        let value = state
        value = Math.imul(value ^ (value >>> 15), value | 1)
        value ^= value + Math.imul(value ^ (value >>> 7), value | 61)
        return ((value ^ (value >>> 14)) >>> 0) / 4294967296
    }
}

const pick = <T>(random: () => number, items: T[]): T =>
    items[Math.floor(random() * items.length)]

const orderMoment = (
    random: () => number,
    monthsAgo: number,
    now: Date
): Date => {
    const monthStart = new Date(now.getFullYear(), now.getMonth() - monthsAgo, 1)
    const lastDay =
        monthsAgo === 0
            ? now.getDate()
            : new Date(monthStart.getFullYear(), monthStart.getMonth() + 1, 0).getDate()
    const day = 1 + Math.floor(random() * lastDay)
    const hour = 11 + Math.floor(random() * 12)
    const minute = Math.floor(random() * 60)
    return new Date(monthStart.getFullYear(), monthStart.getMonth(), day, hour, minute)
}

class SeedDemo extends ConnectToDatabase {
    public static run = async (): Promise<void> => {
        const now = new Date()
        const summary: string[] = []

        await this.con.transaction(async (trx) => {
            const providers: Provider[] = await trx('restaurants')
                .select('id', 'name')
                .orderBy('name')

            const products: Product[] = await trx('products').select(
                'id',
                'name',
                'description',
                'price',
                'photoUrl',
                'provider'
            )

            const providersWithProducts = providers.filter((provider) =>
                products.some((product) => product.provider === provider.id)
            )

            if (providersWithProducts.length === 0) {
                throw new Error(
                    'Nenhum provedor com produtos foi encontrado. Nada foi alterado.'
                )
            }

            // Remove somente a demonstração criada por rodadas anteriores.
            const previousClients = await trx('users')
                .select('id')
                .where('email', 'like', `%${DEMO_EMAIL_DOMAIN}`)
            const previousClientIds = previousClients.map((client) => client.id)

            if (previousClientIds.length > 0) {
                const previousPayments = await trx('payments')
                    .select('id')
                    .whereIn('client_id', previousClientIds)
                const previousPaymentIds = previousPayments.map(
                    (payment) => payment.id
                )

                if (previousPaymentIds.length > 0) {
                    await trx('payment_orders')
                        .whereIn('payment_id', previousPaymentIds)
                        .del()
                    await trx('payments')
                        .whereIn('id', previousPaymentIds)
                        .del()
                }

                await trx('orders').whereIn('client', previousClientIds).del()
                await trx('customer_notifications')
                    .whereIn('customer_id', previousClientIds)
                    .del()
                await trx('reset_password')
                    .whereIn('user_id', previousClientIds)
                    .del()
                await trx('users').whereIn('id', previousClientIds).del()
            }

            const demoPassword = bcrypt.hashSync('demo1234', 10)
            const clients: DemoClient[] = CLIENT_NAMES.map((username, index) => {
                const number = String(index + 1).padStart(2, '0')
                return {
                    id: randomUUID(),
                    username,
                    email: `cliente.demo${number}${DEMO_EMAIL_DOMAIN}`,
                    address: `Rua das Palmeiras, ${100 + index * 7} - Centro, Salvador/BA`
                }
            })

            await trx('users').insert(
                clients.map((client, index) => ({
                    id: client.id,
                    username: client.username,
                    email: client.email,
                    phone: `7198${String(1000000 + index * 137).slice(0, 7)}`,
                    password: demoPassword,
                    street: 'Rua das Palmeiras',
                    cep: '40000-000',
                    number: String(100 + index * 7),
                    neighbourhood: 'Centro',
                    city: 'Salvador',
                    state: 'BA',
                    complement: null
                }))
            )

            let totalOrders = 0

            for (const [providerIndex, provider] of providersWithProducts.entries()) {
                const providerProducts = products.filter(
                    (product) => product.provider === provider.id
                )
                const random = createRandom(8417 + providerIndex * 1000)
                const orders: Record<string, unknown>[] = []
                const payments: Record<string, unknown>[] = []
                const paymentOrders: Record<string, unknown>[] = []

                const addOrder = (state: 'FINISHED' | 'REQUESTED' | 'EXPIRED', monthsAgo: number) => {
                    const client = pick(random, clients)
                    const product = pick(random, providerProducts)
                    const price = Number(product.price)
                    const quantity = price < 60 && random() < 0.35 ? 2 : 1
                    const total = Number((price * quantity).toFixed(2))
                    const moment = orderMoment(random, monthsAgo, now)
                    const orderId = randomUUID()
                    const isPix = random() < 0.45

                    orders.push({
                        id: orderId,
                        product: product.name,
                        price,
                        photoUrl: product.photoUrl,
                        quantity,
                        total,
                        moment,
                        client: client.id,
                        state,
                        archived_at: null,
                        address: client.address,
                        description: product.description,
                        payment: isPix ? 'PIX' : 'CARD',
                        provider: provider.id,
                        productid: product.id
                    })

                    if (state !== 'REQUESTED') {
                        const paymentId = randomUUID()
                        payments.push({
                            id: paymentId,
                            client_id: client.id,
                            external_reference: `demo-${paymentId}`,
                            mercado_pago_id: null,
                            amount: total,
                            method: isPix ? 'pix' : 'credit_card',
                            status: state === 'FINISHED' ? 'APPROVED' : 'EXPIRED',
                            created_at: moment,
                            approved_at: state === 'FINISHED' ? moment : null,
                            expires_at: new Date(moment.getTime() + 30 * 60 * 1000),
                            payment_category: isPix ? 'PIX' : 'CREDIT'
                        })
                        paymentOrders.push({
                            payment_id: paymentId,
                            order_id: orderId
                        })
                    }
                }

                FINISHED_PER_MONTH.forEach((count, monthIndex) => {
                    const monthsAgo = FINISHED_PER_MONTH.length - 1 - monthIndex
                    for (let index = 0; index < count; index += 1) {
                        addOrder('FINISHED', monthsAgo)
                    }
                })

                // Um pouco de operação real sem sujar a receita.
                addOrder('EXPIRED', 1)
                addOrder('EXPIRED', 0)
                addOrder('REQUESTED', 0)
                addOrder('REQUESTED', 0)

                await trx('orders').insert(orders)
                await trx('payments').insert(payments)
                await trx('payment_orders').insert(paymentOrders)

                totalOrders += orders.length
                summary.push(`${provider.name}: ${orders.length} pedidos`)
            }

            summary.push(
                `Total: ${providersWithProducts.length} provedores, ` +
                    `${clients.length} clientes fictícios, ${totalOrders} pedidos.`
            )
        })

        console.log('Seed de demonstração concluído:')
        summary.forEach((line) => console.log(`- ${line}`))
    }

    public static close = async (): Promise<void> => {
        await this.con.destroy()
    }
}

SeedDemo.run()
    .then(() => SeedDemo.close())
    .catch(async (error) => {
        console.error('Falha no seed de demonstração:', error)
        await SeedDemo.close()
        process.exit(1)
    })
