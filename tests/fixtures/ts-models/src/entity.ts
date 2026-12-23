import { Column, Entity, ManyToOne, PrimaryGeneratedColumn } from 'typeorm'

@Entity()
export class Account {
  @PrimaryGeneratedColumn() id: number
  @Column({ unique: true }) handle: string
  @Column({ nullable: true }) bio?: string
  @ManyToOne(() => Owner, (o) => o.accounts) owner: Owner
  helper: string
}

@Entity()
class Owner {
  @PrimaryGeneratedColumn() id: number
}

class NotAnEntity {
  @Column() x: string
}
