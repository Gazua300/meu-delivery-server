import ConnectToDatabase from "./Connexion"


export interface Categories{
    name:string
    value:number
}


export default class CategoriesData extends ConnectToDatabase{
    protected ORDER_TABLE = 'orders'
    protected PRODUCT_TABLE = 'products'


    public getCategoryStatistics = async(providerId:string):Promise<Categories[]>=>{
        const orderTable = this.ORDER_TABLE
        const productTable = this.PRODUCT_TABLE
        try{
            const result = await ConnectToDatabase.con(this.ORDER_TABLE)
                .innerJoin(
                    productTable,
                    function(){
                        this.on(`${orderTable}.productid`, '=', `${productTable}.id`)
                            .andOn(`${orderTable}.provider`, '=', `${productTable}.provider`)
                    }
                )
                .where(`${orderTable}.provider`, providerId)
                .andWhere(`${orderTable}.state`, 'FINISHED')
                .select(`${productTable}.category as name`)
                .sum(`${orderTable}.total as value`)
                .groupBy(`${productTable}.category`)
                .orderBy('value', 'desc')

            return result.map((row:any)=>({
                name: row.name,
                value: Number(row.value)
            }))
        }catch(e:any){
            throw new Error(`Falha ao buscar as estatísticas das categorias: ${e.message || e}`)
        }
    }
}