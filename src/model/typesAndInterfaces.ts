export interface UserModel{
    id:string
    username:string
    email:string
    phone:string
    password:string
    street:string
    cep:string
    number:string 
    neighbourhood:string
    city:string
    state:string
    complement:string
}

export interface RestaurantModel {
    address:string
    phone:string
    category:string
    deliverytime:number
    description:string
    id:string
    logourl:string
    name:string
    shipping:number
    cnpj:string
    password:string
}

export interface ProductModel{
    category:string
    description:string
    id:string
    name:string
    photoUrl:string
    price:number
    provider:string
    stock:number
}

export interface OrderModel{
    id:string
    product:string 
    price:number
    quantity:number
    total:number
    moment:string 
    client:string
    state: 'REQUESTED' | 'FINISHED' | 'EXPIRED'
    provider:string
    productid:string
    payment_status?: string | null
    payment_category?: 'PIX' | 'CREDIT' | 'DEBIT' | null
    payment_approved_at?: Date | string | null
    archived_at?: Date | string | null
}

export interface OrdersByMonthModel {
    month: string;
    orders: number;
}

export interface cepModel{
    cep:string 
    logradouro:string
    complemento:string 
    unidade:string 
    bairro:string 
    localidade:string 
    uf:string 
    estado:string 
    regiao:string 
    ibge:string 
    gia:string 
    ddd:string 
    siafi:string 

}