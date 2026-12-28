package com.example

import android.app.Application
import com.example.data.GoldenOddsRepository
import com.example.data.local.GoldenOddsDatabase
import com.example.data.local.PreferencesManager
import com.example.data.remote.FirebaseService
import com.example.data.remote.FootballApiService
import com.example.data.remote.SlipApiService

class GoldenOddsApp : Application() {
    lateinit var repository: GoldenOddsRepository
        private set

    override fun onCreate() {
        super.onCreate()
        val database = GoldenOddsDatabase.getInstance(this)
        val preferences = PreferencesManager(this)
        val apiService = FootballApiService()
        val firebaseService = FirebaseService(this)
        val slipApiService = SlipApiService()
        repository = GoldenOddsRepository(database.dao(), preferences, apiService, firebaseService, slipApiService)
    }
}
