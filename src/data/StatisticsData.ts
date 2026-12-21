import ConnectToDatabase from "./Connexion"

export interface Statistics{
  title:string
  value:string
}


export interface MonthlyStatistic{
    month:string
    revenue:number
    orders:number
}


export default class StatisticsData extends ConnectToDatabase{
    protected USER_TABLE = 'users'
    protected ORDER_TABLE = 'orders'
    protected PRODUCT_TABLE = 'products'


    public getStatisticsPanel = async(providerId:string):Promise<Statistics[]>=>{
        try{
            const [
                [{ count: totalCustomers }],
                [{ count: totalOrder }],
                [{ count: totalProducts }],
                [{ sum: totalRevenue }]
            ] = await Promise.all([
                ConnectToDatabase.con(this.ORDER_TABLE).where('provider', providerId).countDistinct('client as count'),
                ConnectToDatabase.con(this.ORDER_TABLE).where('provider', providerId).count('id as count'),
                ConnectToDatabase.con(this.PRODUCT_TABLE).where('provider', providerId).count('id as count'),

                ConnectToDatabase.con(this.ORDER_TABLE)
                    .where('provider', providerId)
                    .where('state', 'FINISHED')
                    .sum('total as sum')
            ])
            //specify from what provider this revenue comes
            return [
                {title: 'Revenue', value: totalRevenue || 0},
                {title: 'Customer', value: totalCustomers},
                {title: 'Orders', value: totalOrder},
                {title: 'Products', value: totalProducts},
            ]
        }catch(e:any){
            throw new Error(`Falha ao buscar as estatísticas: ${e.message || e}`)
        }
    }


    public getMonthlyStatistics = async(providerId:string):Promise<MonthlyStatistic[]>=>{
        try{
            const orders = await ConnectToDatabase.con(this.ORDER_TABLE)
                .where('provider', providerId)
                .where('state', 'FINISHED')
                .select('total', 'moment')
            
            const monthlyMap: { [key:string] : { revenue:number, orders:number } } = {}
            
            for(const order of orders){
                const momentValue = order.moment
                if(!momentValue) continue

                const date = new Date(momentValue)
                if(isNaN(date.getTime())) continue

                const year = date.getUTCFullYear()
                const month = String(date.getUTCMonth() + 1).padStart(2, '0')
                const key = `${year}-${month}`    
                
                if(!monthlyMap[key]){
                    monthlyMap[key] = { revenue: 0, orders: 0 }
                }

                monthlyMap[key].revenue += Number(order.total) || 0
                monthlyMap[key].orders += 1
            } 

            const sortedKeys = Object.keys(monthlyMap).sort()

            if(sortedKeys.length === 0) return []

            const [firstYear, firstMonth] = sortedKeys[0].split('-').map(Number)
            const [lastYear, lastMonth] = sortedKeys[sortedKeys.length - 1].split('-').map(Number)

            const result:MonthlyStatistic[] = []

            let year = firstYear
            let month = firstMonth

            while(year < lastYear || (year === lastYear && month <= lastMonth)){
                const key = `${year}-${String(month).padStart(2, '0')}`

                result.push({
                    month: `${String(month).padStart(2, '0')}/${year}`,
                    revenue: Number((monthlyMap[key]?.revenue || 0).toFixed(2)),
                    orders: monthlyMap[key]?.orders || 0
                })

                month += 1
                if(month > 12){
                    month = 1
                    year += 1
                }
            }

            return result
        }catch(e:any){
            throw new Error(`Falha ao buscar as estatísticas mensais: ${e.message || e}`)
        }
    }


    public statisticsPanelForAnalizes = async(providerId:string):Promise<Statistics[]>=>{
        try{
            const now = new Date()
            const startCurrrentMonth = new Date(now.getFullYear(), now.getMonth(), 1)
            const startPreviousMonth = new Date(now.getFullYear(), now.getMonth() - 1, 1)
            const endPreviousMonth = new Date(now.getFullYear(), now.getMonth(), 0, 23, 59, 59)

            const [
                [{ count: totalCustomers }],
                [{ count: totalOrder }],
                [{ sum: totalRevenue }],
                [{ count: currentMonthOrders }],
                [{ count: previousMonthOrders }]
            ] = await Promise.all([
                ConnectToDatabase.con(this.ORDER_TABLE).where('provider', providerId).countDistinct('client as count'),
                ConnectToDatabase.con(this.ORDER_TABLE).where('provider', providerId).count('id as count'),

                ConnectToDatabase.con(this.ORDER_TABLE)
                    .where('provider', providerId)
                    .where('state', 'FINISHED')
                    .sum('total as sum'),

                ConnectToDatabase.con(this.ORDER_TABLE)
                    .where('provider', providerId)
                    .where('state', 'FINISHED')
                    .where('moment', '>=', startCurrrentMonth)
                    .count('id as count'),

                ConnectToDatabase.con(this.ORDER_TABLE)
                    .where('provider', providerId)
                    .where('state', 'FINISHED')
                    .whereBetween('moment', [startPreviousMonth, endPreviousMonth])
                    .count('id as count')
            ])

            const prevCount = Number(previousMonthOrders) || 0
            const currCount = Number(currentMonthOrders) || 0
            let growthPercentage = 0

            if(prevCount === 0){
                growthPercentage = currCount > 0 ? 100 : 0
            }else{
                growthPercentage = Number((((currCount - prevCount) / prevCount) * 100).toFixed(2))
            }

            return [
                { title: 'Revenue', value: totalRevenue || '0.00' },
                { title: 'Customer', value: totalCustomers || 0 },
                { title: 'Orders', value: totalOrder || 0 },
                { title: 'Growth', value: `${growthPercentage}%` }
            ]
        }catch(e:any){
            throw new Error(`Falha ao buscar a porcentagem de crescimento das estatísticas: ${e}`)
        }
    }
}
