package com.shop.domain;

import jakarta.persistence.*;
import java.util.List;

@Entity
@Table(name = "items")
public class Item {
    @Id
    @GeneratedValue
    private Long id;

    @Column(nullable = false, unique = true)
    private String sku;

    private String note;

    @ManyToOne(optional = false)
    private Owner owner;

    @Transient
    private int cache;
}
